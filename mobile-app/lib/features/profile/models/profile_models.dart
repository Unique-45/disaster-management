import 'package:flutter/material.dart';

// ---------------------------------------------------------------------------
// User profile
// ---------------------------------------------------------------------------

class UserProfile {
  final String fullName;
  final String email;
  final String phone;
  final String location;
  final String? avatarUrl;
  final bool isVerified;

  const UserProfile({
    required this.fullName,
    required this.email,
    required this.phone,
    required this.location,
    this.avatarUrl,
    this.isVerified = false,
  });

  /// Derives user initials for avatar fallback (e.g., "Rahul Sharma" -> "RS").
  String get initials {
    final parts = fullName.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty || parts.first.isEmpty) return 'U';
    if (parts.length == 1) return parts.first[0].toUpperCase();
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }

  UserProfile copyWith({
    String? fullName,
    String? email,
    String? phone,
    String? location,
    String? avatarUrl,
    bool? isVerified,
  }) {
    return UserProfile(
      fullName: fullName ?? this.fullName,
      email: email ?? this.email,
      phone: phone ?? this.phone,
      location: location ?? this.location,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      isVerified: isVerified ?? this.isVerified,
    );
  }
}

// ---------------------------------------------------------------------------
// Contribution statistics
// ---------------------------------------------------------------------------

class ContributionStats {
  final int reportsSubmitted;
  final int verifiedReports;
  final int pollsParticipated;

  const ContributionStats({
    required this.reportsSubmitted,
    required this.verifiedReports,
    required this.pollsParticipated,
  });

  ContributionStats copyWith({
    int? reportsSubmitted,
    int? verifiedReports,
    int? pollsParticipated,
  }) {
    return ContributionStats(
      reportsSubmitted: reportsSubmitted ?? this.reportsSubmitted,
      verifiedReports: verifiedReports ?? this.verifiedReports,
      pollsParticipated: pollsParticipated ?? this.pollsParticipated,
    );
  }
}

// ---------------------------------------------------------------------------
// Reward level
// ---------------------------------------------------------------------------

enum RewardLevel {
  bronze,
  silver,
  gold,
  platinum;

  String get label => switch (this) {
    RewardLevel.bronze => 'Bronze',
    RewardLevel.silver => 'Silver',
    RewardLevel.gold => 'Gold',
    RewardLevel.platinum => 'Platinum',
  };

  String get contributorTitle => '$label Contributor';

  int get minPoints => switch (this) {
    RewardLevel.bronze => 0,
    RewardLevel.silver => 500,
    RewardLevel.gold => 2000,
    RewardLevel.platinum => 5000,
  };

  int get maxPoints => switch (this) {
    RewardLevel.bronze => 499,
    RewardLevel.silver => 1999,
    RewardLevel.gold => 4999,
    RewardLevel.platinum => 999999,
  };

  Color get iconColor => switch (this) {
    RewardLevel.bronze => const Color(0xFFCD7F32),
    RewardLevel.silver => const Color(0xFFC0C0C0),
    RewardLevel.gold => const Color(0xFFE9B968),
    RewardLevel.platinum => const Color(0xFFE5E4E2),
  };
}

// ---------------------------------------------------------------------------
// Reward wallet
// ---------------------------------------------------------------------------

class RewardWallet {
  final int totalPoints;

  const RewardWallet({required this.totalPoints});

  /// Sample wallet with 1,250 points (Silver Contributor) matching design specification.
  factory RewardWallet.sample() => const RewardWallet(totalPoints: 1250);

  RewardLevel get currentLevel {
    if (totalPoints >= RewardLevel.platinum.minPoints) {
      return RewardLevel.platinum;
    }
    if (totalPoints >= RewardLevel.gold.minPoints) return RewardLevel.gold;
    if (totalPoints >= RewardLevel.silver.minPoints) return RewardLevel.silver;
    return RewardLevel.bronze;
  }

  RewardLevel? get nextLevel => switch (currentLevel) {
    RewardLevel.bronze => RewardLevel.silver,
    RewardLevel.silver => RewardLevel.gold,
    RewardLevel.gold => RewardLevel.platinum,
    RewardLevel.platinum => null,
  };

  /// Progress toward the next milestone as a value between 0.0 and 1.0.
  /// Matches UI spec: 1,250 / 2,000 = 62.5%.
  double get progress {
    final next = nextLevel;
    if (next == null) return 1.0;
    if (next.minPoints <= 0) return 1.0;
    return (totalPoints / next.minPoints).clamp(0.0, 1.0);
  }

  /// Points remaining to reach the next milestone (e.g. 2,000 - 1,250 = 750).
  int get pointsToNextLevel {
    final next = nextLevel;
    if (next == null) return 0;
    final remaining = next.minPoints - totalPoints;
    return remaining < 0 ? 0 : remaining;
  }

  /// Target point count for the next tier.
  int get nextLevelTargetPoints {
    final next = nextLevel;
    return next?.minPoints ?? totalPoints;
  }
}

// ---------------------------------------------------------------------------
// Reward transaction (history entry)
// ---------------------------------------------------------------------------

class RewardTransaction {
  final String id;
  final String activityName;
  final int pointsEarned;
  final DateTime date;
  final bool isVerified;
  final String? category;

  const RewardTransaction({
    required this.id,
    required this.activityName,
    required this.pointsEarned,
    required this.date,
    this.isVerified = false,
    this.category,
  });

  /// Sample transaction history for UI testing and mock fallback.
  static List<RewardTransaction> samples() {
    final now = DateTime.now();
    return [
      RewardTransaction(
        id: 'tx_001',
        activityName: 'Flood Warning Report',
        pointsEarned: 150,
        date: now.subtract(const Duration(hours: 4)),
        isVerified: true,
        category: 'Disaster Report',
      ),
      RewardTransaction(
        id: 'tx_002',
        activityName: 'Community Safety Poll',
        pointsEarned: 100,
        date: now.subtract(const Duration(days: 1, hours: 2)),
        isVerified: true,
        category: 'Poll Participation',
      ),
      RewardTransaction(
        id: 'tx_003',
        activityName: 'Road Blockage Incident',
        pointsEarned: 150,
        date: now.subtract(const Duration(days: 2, hours: 6)),
        isVerified: true,
        category: 'Disaster Report',
      ),
      RewardTransaction(
        id: 'tx_004',
        activityName: 'Hazard Area Verification',
        pointsEarned: 100,
        date: now.subtract(const Duration(days: 4)),
        isVerified: true,
        category: 'Verification',
      ),
      RewardTransaction(
        id: 'tx_005',
        activityName: 'Water Surge Alert Update',
        pointsEarned: 150,
        date: now.subtract(const Duration(days: 6)),
        isVerified: true,
        category: 'Disaster Report',
      ),
      RewardTransaction(
        id: 'tx_006',
        activityName: 'Emergency Shelter Verification',
        pointsEarned: 100,
        date: now.subtract(const Duration(days: 8)),
        isVerified: true,
        category: 'Verification',
      ),
      RewardTransaction(
        id: 'tx_007',
        activityName: 'Fire Incident Submission',
        pointsEarned: 50,
        date: now.subtract(const Duration(days: 10)),
        isVerified: false,
        category: 'Disaster Report',
      ),
      RewardTransaction(
        id: 'tx_008',
        activityName: 'Evacuation Route Review',
        pointsEarned: 100,
        date: now.subtract(const Duration(days: 12)),
        isVerified: true,
        category: 'Verification',
      ),
      RewardTransaction(
        id: 'tx_009',
        activityName: 'First Responder Activation',
        pointsEarned: 200,
        date: now.subtract(const Duration(days: 15)),
        isVerified: true,
        category: 'Milestone Bonus',
      ),
      RewardTransaction(
        id: 'tx_010',
        activityName: 'Neighborhood Preparedness Poll',
        pointsEarned: 150,
        date: now.subtract(const Duration(days: 18)),
        isVerified: true,
        category: 'Poll Participation',
      ),
    ];
  }
}

// ---------------------------------------------------------------------------
// Achievement
// ---------------------------------------------------------------------------

class Achievement {
  final String id;
  final String title;
  final String description;
  final bool isUnlocked;
  final IconData icon;
  final Color badgeColor;

  const Achievement({
    required this.id,
    required this.title,
    required this.description,
    required this.isUnlocked,
    required this.icon,
    required this.badgeColor,
  });

  /// The four primary achievements matching the visual reference design.
  static List<Achievement> defaults() => const [
    Achievement(
      id: 'first_responder',
      title: 'First Responder',
      description: 'Submitted your first report',
      isUnlocked: false,
      icon: Icons.emergency_outlined,
      badgeColor: Color(0xFFE9654B),
    ),
    Achievement(
      id: 'alert_hero',
      title: 'Alert Hero',
      description: 'Shared 10+ useful updates',
      isUnlocked: false,
      icon: Icons.cell_tower,
      badgeColor: Color(0xFF426A9B),
    ),
    Achievement(
      id: 'community_helper',
      title: 'Community Helper',
      description: 'Supported community safety',
      isUnlocked: false,
      icon: Icons.groups_outlined,
      badgeColor: Color(0xFF4D9B78),
    ),
    Achievement(
      id: 'awareness_champion',
      title: 'Awareness Champion',
      description: 'Report 5+ disaster awareness activities',
      isUnlocked: false,
      icon: Icons.lock_outline,
      badgeColor: Color(0xFF8491A0),
    ),
  ];
}

// ---------------------------------------------------------------------------
// Account & Safety menu item
// ---------------------------------------------------------------------------

class AccountMenuItem {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? routeName;
  final bool isDestructive;

  const AccountMenuItem({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.routeName,
    this.isDestructive = false,
  });

  /// The settings items specified in the requirements plus Log Out.
  static List<AccountMenuItem> defaults() => const [
    AccountMenuItem(
      icon: Icons.person_outline_rounded,
      title: 'Personal Information',
      subtitle: 'Update your name, phone and email',
    ),
    AccountMenuItem(
      icon: Icons.groups_outlined,
      title: 'Emergency Contacts',
      subtitle: 'Manage your trusted contacts',
    ),
    AccountMenuItem(
      icon: Icons.location_on_outlined,
      title: 'Saved Locations',
      subtitle: 'Home, work and other important places',
    ),
    AccountMenuItem(
      icon: Icons.notifications_none_rounded,
      title: 'Notification Preferences',
      subtitle: 'Manage disaster alerts and updates',
      routeName: '/settings',
    ),
    AccountMenuItem(
      icon: Icons.description_outlined,
      title: 'My Reports',
      subtitle: 'Track and manage your submitted reports',
      routeName: '/my_reports',
    ),
    AccountMenuItem(
      icon: Icons.language_outlined,
      title: 'Language Settings',
      subtitle: 'Change app language and regional settings',
    ),
    AccountMenuItem(
      icon: Icons.security_outlined,
      title: 'Privacy & Security',
      subtitle: 'Manage your account security and data sharing',
      routeName: '/settings',
    ),
    AccountMenuItem(
      icon: Icons.help_outline_rounded,
      title: 'Help & Support',
      subtitle: 'Get support, FAQs and emergency guides',
    ),
  ];
}
