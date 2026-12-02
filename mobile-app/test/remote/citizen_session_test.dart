import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/core/theme/app_theme.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/home/home_controller.dart';
import 'package:mobile_app/features/settings/citizen_credential_store.dart';
import 'package:mobile_app/features/settings/citizen_session.dart';
import 'package:mobile_app/features/settings/settings_screen.dart';
import 'package:mobile_app/mock/mock_alert_repository.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:mobile_app/services/location_service.dart';
import 'package:provider/provider.dart';

class _TestStore implements CitizenCredentialStore {
  String? value;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String value) async => this.value = value;
  @override
  Future<void> delete() async => value = null;
}

const user = 'df874876-422a-4909-aaee-6dbf183eec74';
const id = '5ca1b4a3-4f8c-437b-8e10-9601a3a549ff';

http.Response response(String access, {String? refresh}) => http.Response(
  jsonEncode({
    'success': true,
    'data': {
      'user': {'id': user, 'role': 'CITIZEN'},
      'sessionId': id,
      'token': access,
      'refreshToken': ?refresh,
    },
  }),
  200,
);

void main() {
  const base = 'https://resq.example.invalid/api';

  test(
    'native restart rotates the saved secret and logout clears it',
    () async {
      final store = _TestStore()..value = 'before-restart';
      final api = ApiClient(
        baseUrl: base,
        client: MockClient((request) async {
          if (request.url.path.endsWith('/refresh')) {
            expect(jsonDecode(request.body), {'token': 'before-restart'});
            return response('access', refresh: 'after-restart');
          }
          expect(request.url.path, endsWith('/session/end'));
          expect(jsonDecode(request.body), {'token': 'after-restart'});
          return http.Response('{"success":true}', 200);
        }),
      );
      final session = CitizenSession(api, web: false, store: store);
      await session.restore();
      expect(session.userId, user);
      expect(store.value, 'after-restart');
      expect(await session.signOut(), isNull);
      expect(store.value, isNull);
      expect(api.authToken, isNull);
      session.dispose();
      api.dispose();
    },
  );

  test(
    'OD-04 offline restart unlocks only the last authenticated local account and reconnects before server access',
    () async {
      final store = _TestStore(), owner = _TestStore();
      var offline = false;
      final api = ApiClient(
        baseUrl: base,
        client: MockClient((_) async {
          if (offline) throw http.ClientException('offline');
          return response('valid', refresh: 'exercise-refresh');
        }),
      );
      final first = CitizenSession(
        api,
        web: false,
        store: store,
        offlineOwnerStore: owner,
      );
      await first.signIn('local@example.invalid', 'exercise-password');
      expect(first.userId, user);
      first.dispose();
      api.clearAuthToken();
      offline = true;
      final restored = CitizenSession(
        api,
        web: false,
        store: store,
        offlineOwnerStore: owner,
      );
      await restored.restore();
      expect(restored.offlineOnly, true);
      expect(restored.userId, user);
      expect(api.authToken, isNull);
      offline = false;
      await restored.reconnect();
      expect(restored.offlineOnly, false);
      expect(api.authToken, 'valid');
      restored.dispose();
      api.dispose();
    },
  );

  test('terminal native refresh denial clears the stored credential', () async {
    final store = _TestStore()..value = 'revoked';
    final api = ApiClient(
      baseUrl: base,
      client: MockClient((_) async {
        return http.Response('{"success":false}', 401);
      }),
    );
    final session = CitizenSession(api, web: false, store: store);
    await session.restore();
    expect(session.userId, isNull);
    expect(store.value, isNull);
    session.dispose();
    api.dispose();
  });

  test(
    'browser restoration uses cookie transport and simultaneous 401s refresh once',
    () async {
      var calls = 0;
      final auth = ApiClient(
        baseUrl: base,
        client: MockClient((request) async {
          expect(request.headers['X-ResQ-Session'], 'web');
          expect(jsonDecode(request.body), isEmpty);
          return response('access-${++calls}');
        }),
      );
      final session = CitizenSession(auth, web: true);
      await session.restore();
      final workspace = ApiClient(
        baseUrl: base,
        sessionToken: () => auth.authToken,
        renewSession: session.renew,
        client: MockClient(
          (request) async =>
              request.headers['Authorization'] == 'Bearer access-1'
              ? http.Response('{"success":false}', 401)
              : http.Response('{"success":true}', 200),
        ),
      );
      final results = await Future.wait([
        workspace.get('/example'),
        workspace.get('/example'),
      ]);
      expect(results.every((result) => result['success'] == true), isTrue);
      expect(calls, 2);
      workspace.dispose();
      session.dispose();
      auth.dispose();
    },
  );

  testWidgets(
    'ChangeNotifierProvider<CitizenSession>.value renders SettingsScreen and signs out cleanly',
    (tester) async {
      final store = _TestStore();
      final auth = ApiClient(
        baseUrl: base,
        client: MockClient((request) async {
          if (request.url.path.endsWith('/login')) {
            return response('access-1', refresh: 'refresh-1');
          }
          expect(request.url.path, endsWith('/session/end'));
          return http.Response('{"success":true}', 200);
        }),
      );
      final session = CitizenSession(auth, web: false, store: store);
      await session.signIn('citizen@resq-demo.invalid', 'exercise-password');
      expect(session.userId, user);

      final homeController = HomeController(
        emergencyRepository: MockEmergencyRepository(isSimulatedOnline: true),
        alertRepository: MockAlertRepository(),
        locationService: MockLocationService(),
      );

      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<CitizenSession>.value(value: session),
            Provider<ApiClient>.value(value: auth),
            ChangeNotifierProvider<HomeController>.value(value: homeController),
          ],
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: const SettingsScreen(),
          ),
        ),
      );
      await tester.pump();

      expect(tester.takeException(), isNull);
      expect(find.text('Citizen account'), findsOneWidget);
      expect(find.text('citizen@resq-demo.invalid'), findsOneWidget);
      expect(find.text('Sign out'), findsOneWidget);

      await tester.tap(find.text('Sign out'));
      await tester.pumpAndSettle();

      expect(session.userId, isNull);
      expect(store.value, isNull);

      homeController.dispose();
      session.dispose();
      auth.dispose();
    },
  );
}
