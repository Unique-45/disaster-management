import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/data/remote/api_client.dart';
import 'package:mobile_app/features/assistance/community_screen.dart';
import 'package:mobile_app/features/profile/services/citizen_wallet.dart';
import 'package:mobile_app/features/settings/citizen_session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/data/repositories/alert_repository.dart';
import 'package:mobile_app/data/repositories/emergency_repository.dart';
import 'package:mobile_app/features/profile/models/profile_models.dart';
import 'package:mobile_app/features/profile/profile_controller.dart';
import 'package:mobile_app/features/profile/screens/profile_screen.dart';
import 'package:mobile_app/features/profile/screens/reward_history_screen.dart';
import 'package:mobile_app/mock/mock_alert_repository.dart';
import 'package:mobile_app/mock/mock_emergency_repository.dart';
import 'package:provider/provider.dart';

Widget createProfileTestApp({
  ProfileController? controller,
  ApiClient? api,
  CitizenSession? session,
  EmergencyRepository? emergencyRepo,
  AlertRepository? alertRepo,
}) {
  final eRepo =
      emergencyRepo ?? MockEmergencyRepository(isSimulatedOnline: true);
  final aRepo = alertRepo ?? MockAlertRepository();
  final pController =
      controller ??
      ProfileController(emergencyRepository: eRepo, alertRepository: aRepo);

  return MultiProvider(
    providers: [
      if (api != null) Provider<ApiClient>.value(value: api),
      if (api != null)
        ChangeNotifierProvider(create: (_) => CitizenWallet(api)),
      if (session != null)
        ChangeNotifierProvider<CitizenSession>.value(value: session),
      Provider<EmergencyRepository>.value(value: eRepo),
      Provider<AlertRepository>.value(value: aRepo),
      ChangeNotifierProvider<ProfileController>.value(value: pController),
    ],
    child: MaterialApp(
      routes: {
        '/': (_) => const ProfileScreen(),
        '/profile': (_) => const ProfileScreen(),
        '/reward_history': (_) => api == null
            ? const RewardHistoryScreen()
            : const CommunityRewardsScreen(),
        '/my_reports': (_) => const Scaffold(body: Text('My Reports Screen')),
        '/settings': (_) => const Scaffold(body: Text('Settings Screen')),
        '/alerts': (_) => const Scaffold(body: Text('Alerts Screen')),
        '/leaderboard': (_) =>
            const Scaffold(body: Text('Leaderboard destination')),
        '/map': (_) => const Scaffold(body: Text('Map Screen')),
      },
      initialRoute: '/',
    ),
  );
}

void main() {
  group('RewardWallet Model Tests', () {
    test(
      'Calculates tier, progress and remaining points correctly for Silver',
      () {
        const wallet = RewardWallet(totalPoints: 1250);

        expect(wallet.currentLevel, equals(RewardLevel.silver));
        expect(wallet.nextLevel, equals(RewardLevel.gold));
        expect(wallet.pointsToNextLevel, equals(750));
        expect(wallet.progress, closeTo(0.625, 0.001));
      },
    );

    test('Calculates Bronze and Platinum boundaries correctly', () {
      const bronzeWallet = RewardWallet(totalPoints: 200);
      expect(bronzeWallet.currentLevel, equals(RewardLevel.bronze));
      expect(bronzeWallet.nextLevel, equals(RewardLevel.silver));
      expect(bronzeWallet.pointsToNextLevel, equals(300));

      const platWallet = RewardWallet(totalPoints: 5500);
      expect(platWallet.currentLevel, equals(RewardLevel.platinum));
      expect(platWallet.nextLevel, isNull);
      expect(platWallet.pointsToNextLevel, equals(0));
      expect(platWallet.progress, equals(1.0));
    });
  });

  group('ProfileController Tests', () {
    test('Initializes with default user profile and data', () async {
      final eRepo = MockEmergencyRepository(isSimulatedOnline: true);
      final aRepo = MockAlertRepository();
      final controller = ProfileController(
        emergencyRepository: eRepo,
        alertRepository: aRepo,
      );

      await controller.loadProfile();

      expect(controller.userProfile.fullName, equals('Exercise Citizen'));
      expect(controller.userProfile.email, equals('citizen@example.invalid'));
      expect(controller.userProfile.isVerified, isTrue);
      expect(controller.wallet.totalPoints, equals(1250));
      expect(controller.stats.reportsSubmitted, equals(18));
      expect(controller.stats.verifiedReports, equals(12));
      expect(controller.stats.pollsParticipated, equals(5));
      expect(controller.achievements.length, equals(4));
      expect(controller.achievements.every((item) => !item.isUnlocked), isTrue);
    });

    test('updateProfile modifies details in-memory', () async {
      final eRepo = MockEmergencyRepository(isSimulatedOnline: true);
      final aRepo = MockAlertRepository();
      final controller = ProfileController(
        emergencyRepository: eRepo,
        alertRepository: aRepo,
      );

      await controller.loadProfile();
      await controller.updateProfile(
        fullName: 'Jane Doe',
        location: 'Delhi, India',
      );

      expect(controller.userProfile.fullName, equals('Jane Doe'));
      expect(controller.userProfile.location, equals('Delhi, India'));
      expect(controller.userProfile.initials, equals('JD'));
    });
  });

  group('ProfileScreen', () {
    testWidgets('Simulation is labeled and opens activity and reward history', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(390, 850);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(createProfileTestApp());
      await tester.pumpAndSettle();
      expect(find.text('Simulation'), findsOneWidget);
      expect(find.text('Exercise Citizen'), findsOneWidget);
      expect(find.text('Verified User'), findsNothing);

      await tester.tap(find.text('My Activity'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('My Reports'));
      await tester.pumpAndSettle();
      expect(find.text('My Reports Screen'), findsOneWidget);
      tester.state<NavigatorState>(find.byType(Navigator)).pop();
      await tester.pumpAndSettle();
      tester.state<NavigatorState>(find.byType(Navigator)).pop();
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('My Wallet'));
      await tester.tap(find.text('My Wallet'));
      await tester.pumpAndSettle();
      expect(find.byType(RewardHistoryScreen), findsOneWidget);
      expect(find.text('Locked'), findsNWidgets(4));
      await tester.scrollUntilVisible(find.text('Recent Transactions'), 150);
      expect(find.text('Recent Transactions'), findsOneWidget);
    });

    testWidgets(
      'Live profile shares wallet balance, hides photo and verification, and signs out',
      (tester) async {
        tester.view.physicalSize = const Size(390, 850);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        var points = 125;
        var name = 'Test Citizen';
        var signOuts = 0;
        final api = ApiClient(
          baseUrl: 'https://fixture.invalid',
          initialToken: 'test-citizen-token',
          client: MockClient((request) async {
            final path = request.url.path;
            if (request.method == 'PATCH' && path == '/api/v1/auth/profile') {
              name = (jsonDecode(request.body) as Map)['displayName'] as String;
            }
            if (path == '/api/v1/auth/session/end') signOuts++;
            final data = switch (path) {
              '/api/v1/auth/profile' => {
                'displayName': name,
                'maskedEmail': 't***@example.org',
                'emailVerified': true,
                'photoBase64': 'ignored-photo',
              },
              '/api/v1/community/rewards' => {
                'availablePoints': points,
                'items': [],
                'badges': ['First Contribution', 'Community Ally'],
                'verifiedContributions': 5,
                'pendingContributions': 0,
                'lifetimeEarned': points,
                'reversed': 0,
              },
              '/api/v1/community/leaderboard' => {
                'optedIn': true,
                'ownAlias': 'alias-2',
                'items': [
                  {'alias': 'alias-1', 'rank': 1},
                  {'alias': 'alias-2', 'rank': 12},
                ],
              },
              '/api/v1/auth/session/end' => <String, dynamic>{},
              _ => throw StateError('Unexpected request ${request.url}'),
            };
            return http.Response(
              jsonEncode({'success': true, 'data': data}),
              200,
            );
          }),
        );
        addTearDown(api.dispose);
        final session = CitizenSession(api, web: true)
          ..userId = 'fixture-citizen';
        addTearDown(session.dispose);
        await tester.pumpWidget(
          createProfileTestApp(api: api, session: session),
        );
        await tester.pumpAndSettle();
        expect(find.text('Test Citizen'), findsOneWidget);
        expect(find.text('Verified User'), findsNothing);
        expect(find.byType(Image), findsNothing);
        expect(find.byTooltip('Change profile photo'), findsNothing);
        expect(find.text('125'), findsOneWidget);
        expect(find.text('#12'), findsOneWidget);
        expect(find.text('Exercise Citizen'), findsNothing);

        await tester.tap(find.text('Rank'));
        await tester.pumpAndSettle();
        expect(find.text('Leaderboard destination'), findsOneWidget);
        tester.state<NavigatorState>(find.byType(Navigator)).pop();
        await tester.pumpAndSettle();

        await tester.tap(find.text('My Account'));
        await tester.pumpAndSettle();
        await tester.enterText(find.byType(TextField), 'Edited Citizen');
        await tester.tap(find.text('Save display name'));
        await tester.pumpAndSettle();
        expect(find.text('Display name saved.'), findsOneWidget);
        tester.state<NavigatorState>(find.byType(Navigator)).pop();
        await tester.pumpAndSettle();
        expect(find.text('Edited Citizen'), findsOneWidget);

        await tester.tap(find.text('My Wallet'));
        await tester.pumpAndSettle();
        expect(find.text('125'), findsOneWidget);
        expect(find.text('Locked'), findsNWidgets(4));
        expect(find.byIcon(Icons.workspace_premium_outlined), findsNothing);
        points = 150;
        await tester.tap(find.byTooltip('Refresh'));
        await tester.pumpAndSettle();
        expect(find.text('150'), findsOneWidget);
        final walletContext = tester.element(
          find.byType(CommunityRewardsScreen),
        );
        expect(walletContext.read<CitizenWallet>().availablePoints, 150);
        await tester.tap(find.byTooltip('Back'));
        await tester.pumpAndSettle();
        expect(find.text('150'), findsOneWidget);

        ScaffoldMessenger.of(
          tester.element(find.byType(ProfileScreen)),
        ).clearSnackBars();
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text('Log Out'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Log Out'));
        await tester.pumpAndSettle();
        expect(signOuts, 0);
        await tester.tap(find.widgetWithText(FilledButton, 'Log Out'));
        await tester.pumpAndSettle();
        expect(signOuts, 1);
        expect(session.userId, isNull);
      },
    );
  });
}
