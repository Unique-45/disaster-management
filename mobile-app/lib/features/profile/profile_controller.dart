import 'dart:math';
import 'package:flutter/foundation.dart';

import '../../data/repositories/alert_repository.dart';
import '../../data/repositories/emergency_repository.dart';
import '../../models/emergency.dart';
import 'models/profile_models.dart';
import 'services/profile_service.dart';

/// State management controller for the Profile feature.
///
/// Seamlessly coordinates profile attributes, contribution statistics,
/// reward wallet balance, achievement statuses, and settings navigation.
class ProfileController extends ChangeNotifier {
  final EmergencyRepository _emergencyRepo;
  final ProfileService _profileService;

  bool _isLoading = false;
  String? _errorMessage;

  UserProfile _userProfile = const UserProfile(
    fullName: 'Rahul Sharma',
    email: 'rahul.sharma@gmail.com',
    phone: '+91 98765 43210',
    location: 'Meerut, Uttar Pradesh',
    avatarUrl: 'avatar.png',
    isVerified: true,
  );

  ContributionStats _stats = const ContributionStats(
    reportsSubmitted: 18,
    verifiedReports: 12,
    pollsParticipated: 5,
  );

  RewardWallet _wallet = const RewardWallet(totalPoints: 1250);
  List<Achievement> _achievements = Achievement.defaults();
  final List<AccountMenuItem> _menuItems = AccountMenuItem.defaults();
  List<RewardTransaction> _rewardHistory = RewardTransaction.samples();

  ProfileController({
    required EmergencyRepository emergencyRepository,
    AlertRepository? alertRepository,
    ProfileService? profileService,
  })  : _emergencyRepo = emergencyRepository,
        _profileService = profileService ?? MockProfileService() {
    loadProfile();
  }

  // ---------------------------------------------------------------------------
  // Getters
  // ---------------------------------------------------------------------------

  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  UserProfile get userProfile => _userProfile;
  ContributionStats get stats => _stats;
  RewardWallet get wallet => _wallet;
  List<Achievement> get achievements => _achievements;
  List<AccountMenuItem> get menuItems => _menuItems;
  List<RewardTransaction> get rewardHistory => _rewardHistory;

  // ---------------------------------------------------------------------------
  // Data loading
  // ---------------------------------------------------------------------------

  Future<void> loadProfile() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      // 1. Fetch user profile from profile service
      final baseProfile = await _profileService.getUserProfile();
      _userProfile = baseProfile;

      // 2. Fetch baseline data
      final baseStats = await _profileService.getContributionStats();
      final baseWallet = await _profileService.getRewardWallet();
      final baseHistory = await _profileService.getRewardHistory();
      final baseAchievements = await _profileService.getAchievements();

      // 3. Inspect live repository data if available
      final liveReports = await _emergencyRepo.getMyReports();

      if (liveReports.isNotEmpty) {
        final liveSubmitted = liveReports.length;
        final liveVerified = liveReports
            .where((r) => r.verificationStatus == VerificationStatus.verified)
            .length;

        // Take max of base mock stats and live count so demo data is preserved
        // if user hasn't created 18 reports yet.
        final totalSubmitted = max(baseStats.reportsSubmitted, liveSubmitted);
        final totalVerified = max(baseStats.verifiedReports, liveVerified);

        _stats = ContributionStats(
          reportsSubmitted: totalSubmitted,
          verifiedReports: totalVerified,
          pollsParticipated: baseStats.pollsParticipated,
        );

        // Dynamically append new live report transactions to reward history
        final dynamicHistory = List<RewardTransaction>.from(baseHistory);
        for (final report in liveReports) {
          final isVerified =
              report.verificationStatus == VerificationStatus.verified;
          final points = 50 + (isVerified ? 100 : 0);
          final alreadyPresent =
              dynamicHistory.any((tx) => tx.id == report.clientReportId);
          if (!alreadyPresent) {
            dynamicHistory.insert(
              0,
              RewardTransaction(
                id: report.clientReportId,
                activityName: '${report.type.label} Report',
                pointsEarned: points,
                date: report.createdAt,
                isVerified: isVerified,
                category: 'Disaster Report',
              ),
            );
          }
        }
        _rewardHistory = dynamicHistory;

        // Calculate dynamic reward points
        final livePoints =
            (totalSubmitted * 50) + (totalVerified * 100) + (baseStats.pollsParticipated * 50);
        final dynamicTotalPoints = max(baseWallet.totalPoints, livePoints);
        _wallet = RewardWallet(totalPoints: dynamicTotalPoints);

        // Update achievements unlock status based on live progress
        _achievements = baseAchievements.map((a) {
          final isUnlocked = switch (a.id) {
            'first_responder' => totalSubmitted >= 1,
            'alert_hero' => totalVerified >= 5,
            'community_helper' => true,
            'awareness_champion' => false,
            _ => a.isUnlocked,
          };
          return Achievement(
            id: a.id,
            title: a.title,
            description: a.description,
            icon: a.icon,
            badgeColor: a.badgeColor,
            isUnlocked: isUnlocked,
          );
        }).toList();
      } else {
        _stats = baseStats;
        _wallet = baseWallet;
        _rewardHistory = baseHistory;
        _achievements = baseAchievements;
      }
    } catch (e) {
      _errorMessage = 'Unable to sync latest profile data: $e';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  /// Updates user profile details locally and through service.
  Future<void> updateProfile({
    String? fullName,
    String? email,
    String? phone,
    String? location,
    String? avatarUrl,
  }) async {
    final updated = _userProfile.copyWith(
      fullName: fullName,
      email: email,
      phone: phone,
      location: location,
      avatarUrl: avatarUrl,
    );
    _userProfile = updated;
    notifyListeners();

    try {
      await _profileService.updateUserProfile(updated);
    } catch (_) {
      // In-memory update already applied.
    }
  }

  /// Re-fetches all profile data from repositories and services.
  Future<void> refreshProfile() => loadProfile();
}
