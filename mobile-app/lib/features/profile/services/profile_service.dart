import '../models/profile_models.dart';

/// Abstract service contract for user profile and reward data operations.
abstract class ProfileService {
  Future<UserProfile> getUserProfile();
  Future<UserProfile> updateUserProfile(UserProfile profile);
  Future<ContributionStats> getContributionStats();
  Future<RewardWallet> getRewardWallet();
  Future<List<RewardTransaction>> getRewardHistory();
  Future<List<Achievement>> getAchievements();
}

/// Clean mock implementation that provides default data conforming to the
/// visual specification while backend profile and reward endpoints are being built.
class MockProfileService implements ProfileService {
  UserProfile _profile = const UserProfile(
    fullName: 'Exercise Citizen',
    email: 'citizen@example.invalid',
    phone: '+91 98765 43210',
    location: 'Meerut, Uttar Pradesh',
    avatarUrl: 'avatar.png',
    isVerified: true,
  );

  final ContributionStats _stats = const ContributionStats(
    reportsSubmitted: 18,
    verifiedReports: 12,
    pollsParticipated: 5,
  );

  final RewardWallet _wallet = const RewardWallet(totalPoints: 1250);

  final List<RewardTransaction> _transactions = RewardTransaction.samples();

  final List<Achievement> _achievements = Achievement.defaults();

  @override
  Future<UserProfile> getUserProfile() async {
    return _profile;
  }

  @override
  Future<UserProfile> updateUserProfile(UserProfile profile) async {
    _profile = profile;
    return _profile;
  }

  @override
  Future<ContributionStats> getContributionStats() async {
    return _stats;
  }

  @override
  Future<RewardWallet> getRewardWallet() async {
    return _wallet;
  }

  @override
  Future<List<RewardTransaction>> getRewardHistory() async {
    return List.unmodifiable(_transactions);
  }

  @override
  Future<List<Achievement>> getAchievements() async {
    return List.unmodifiable(_achievements);
  }
}
