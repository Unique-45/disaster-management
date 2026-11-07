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
  EmergencyRepository? emergencyRepo,
  AlertRepository? alertRepo,
}) {
  final eRepo = emergencyRepo ?? MockEmergencyRepository(isSimulatedOnline: true);
  final aRepo = alertRepo ?? MockAlertRepository();
  final pController = controller ??
      ProfileController(
        emergencyRepository: eRepo,
        alertRepository: aRepo,
      );

  return MultiProvider(
    providers: [
      Provider<EmergencyRepository>.value(value: eRepo),
      Provider<AlertRepository>.value(value: aRepo),
      ChangeNotifierProvider<ProfileController>.value(value: pController),
    ],
    child: MaterialApp(
      routes: {
        '/': (_) => const ProfileScreen(),
        '/profile': (_) => const ProfileScreen(),
        '/reward_history': (_) => const RewardHistoryScreen(),
        '/my_reports': (_) => const Scaffold(body: Text('My Reports Screen')),
        '/settings': (_) => const Scaffold(body: Text('Settings Screen')),
        '/alerts': (_) => const Scaffold(body: Text('Alerts Screen')),
        '/map': (_) => const Scaffold(body: Text('Map Screen')),
      },
      initialRoute: '/',
    ),
  );
}

void main() {
  group('RewardWallet Model Tests', () {
    test('Calculates tier, progress and remaining points correctly for Silver', () {
      const wallet = RewardWallet(totalPoints: 1250);

      expect(wallet.currentLevel, equals(RewardLevel.silver));
      expect(wallet.nextLevel, equals(RewardLevel.gold));
      expect(wallet.pointsToNextLevel, equals(750));
      expect(wallet.progress, closeTo(0.625, 0.001));
    });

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

      expect(controller.userProfile.fullName, equals('Rahul Sharma'));
      expect(controller.userProfile.email, equals('rahul.sharma@gmail.com'));
      expect(controller.userProfile.isVerified, isTrue);
      expect(controller.wallet.totalPoints, equals(1250));
      expect(controller.stats.reportsSubmitted, equals(18));
      expect(controller.stats.verifiedReports, equals(12));
      expect(controller.stats.pollsParticipated, equals(5));
      expect(controller.achievements.length, equals(4));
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

  group('ProfileScreen Widget Tests', () {
    testWidgets('Renders all required sections in order', (tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(() => tester.view.resetPhysicalSize());

      await tester.pumpWidget(createProfileTestApp());
      await tester.pumpAndSettle();

      // 1. Header components
      expect(find.text('Profile'), findsOneWidget);
      expect(find.text('Manage your account and safety'), findsOneWidget);
      expect(find.text('Rahul Sharma'), findsOneWidget);
      expect(find.text('rahul.sharma@gmail.com'), findsOneWidget);
      expect(find.text('+91 98765 43210'), findsOneWidget);
      expect(find.text('Meerut, Uttar Pradesh'), findsOneWidget);
      expect(find.text('Edit Profile'), findsOneWidget);
      expect(find.byIcon(Icons.verified), findsOneWidget);

      // 2. Contribution statistics
      expect(find.text('My Contribution'), findsOneWidget);
      expect(find.text('Lifetime'), findsOneWidget);
      expect(find.text('Reports\nSubmitted'), findsOneWidget);
      expect(find.text('Verified\nReports'), findsOneWidget);
      expect(find.text('Polls\nParticipated'), findsOneWidget);

      // 3. Reward wallet
      expect(find.text('Reward Wallet'), findsOneWidget);
      expect(find.text('Silver Contributor'), findsOneWidget);
      expect(find.text('1,250'), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (w) =>
              w is RichText &&
              w.text.toPlainText().contains('Next Level: Gold Contributor'),
        ),
        findsOneWidget,
      );
      expect(find.text('View Reward History'), findsOneWidget);

      // 4. Achievements
      expect(find.text('Achievements'), findsOneWidget);
      expect(find.text('View All'), findsOneWidget);
      expect(find.text('First Responder'), findsOneWidget);
      expect(find.text('Alert Hero'), findsOneWidget);
      expect(find.text('Community Helper'), findsOneWidget);
      expect(find.text('Awareness Champion'), findsOneWidget);

      // 5. Account & Safety
      expect(find.text('Account & Safety'), findsOneWidget);
      expect(find.text('Personal Information'), findsOneWidget);
      expect(find.text('Emergency Contacts'), findsOneWidget);
      expect(find.text('Saved Locations'), findsOneWidget);
      expect(find.text('Notification Preferences'), findsOneWidget);
      expect(find.text('My Reports'), findsOneWidget);
      expect(find.text('Language Settings'), findsOneWidget);
      expect(find.text('Privacy & Security'), findsOneWidget);
      expect(find.text('Help & Support'), findsOneWidget);
      expect(find.text('Sign Out'), findsOneWidget);
    });

    testWidgets('Tapping View Reward History navigates to RewardHistoryScreen', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(() => tester.view.resetPhysicalSize());

      await tester.pumpWidget(createProfileTestApp());
      await tester.pumpAndSettle();

      final historyButton = find.text('View Reward History');
      expect(historyButton, findsOneWidget);

      await tester.ensureVisible(historyButton);
      await tester.tap(historyButton);
      await tester.pumpAndSettle();

      expect(find.text('Recent Transactions'), findsOneWidget);
      expect(find.text('Total Points Earned'), findsOneWidget);
    });

    testWidgets('Tapping Edit Profile opens edit sheet', (tester) async {
      await tester.pumpWidget(createProfileTestApp());
      await tester.pumpAndSettle();

      final editButton = find.text('Edit Profile');
      await tester.tap(editButton);
      await tester.pumpAndSettle();

      expect(find.text('Save Changes'), findsOneWidget);
      expect(find.text('Full Name'), findsOneWidget);
    });

    testWidgets('Tapping Sign Out opens confirmation dialog', (tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(() => tester.view.resetPhysicalSize());

      await tester.pumpWidget(createProfileTestApp());
      await tester.pumpAndSettle();

      final logoutItem = find.text('Sign Out');
      expect(logoutItem, findsOneWidget);

      await tester.ensureVisible(logoutItem);
      await tester.tap(logoutItem);
      await tester.pumpAndSettle();

      expect(find.text('Are you sure you want to log out of your account on this device?\n\nYour emergency distress settings and pending offline reports will be retained.'), findsOneWidget);
    });
  });
}
