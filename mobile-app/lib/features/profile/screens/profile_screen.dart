import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/profile_models.dart';
import '../profile_controller.dart';
import '../theme/profile_colors.dart';
import '../widgets/account_safety_section.dart';
import '../widgets/achievement_section.dart';
import '../widgets/contribution_stats.dart';
import '../widgets/profile_bottom_nav.dart';
import '../widgets/profile_header.dart';
import '../widgets/reward_wallet_card.dart';
import 'reward_history_screen.dart';

/// Premium Profile Page for the Disaster Management application.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = context.watch<ProfileController>();

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          color: ProfileColors.mainBackground,
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            stops: [0.0, 0.18, 0.45, 1.0],
            colors: [
              Color(0xFFD6E7F8), // Soft sky-blue wash at the very top
              Color(0xFFE8F1FA),
              Color(0xFFF2F5F9),
              Color(0xFFF3F6FA),
            ],
          ),
        ),
        child: SafeArea(
          child: RefreshIndicator(
            color: ProfileColors.primaryBlue,
            onRefresh: controller.refreshProfile,
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SizedBox(height: 16),

                  // ── A. Profile Header ─────────────────────────────────────────
                  ProfileHeader(
                    profile: controller.userProfile,
                    onEditProfile: () => _showEditProfileSheet(context, controller),
                  ),
                  const SizedBox(height: 20),

                  // ── B. My Contribution ────────────────────────────────────────
                  ContributionStatsSection(
                    stats: controller.stats,
                    onFilterTap: () => _showContributionFilter(context),
                  ),
                  const SizedBox(height: 20),

                  // ── C. Reward Wallet ──────────────────────────────────────────
                  RewardWalletCard(
                    wallet: controller.wallet,
                    onViewHistory: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const RewardHistoryScreen(),
                        ),
                      );
                    },
                  ),
                  const SizedBox(height: 20),

                  // ── D. Achievements ───────────────────────────────────────────
                  AchievementSection(
                    achievements: controller.achievements,
                    onViewAll: () => _showAllAchievementsSheet(
                      context,
                      controller.achievements,
                    ),
                  ),
                  const SizedBox(height: 20),

                  // ── E. Account & Safety ───────────────────────────────────────
                  AccountSafetySection(
                    menuItems: controller.menuItems,
                    onItemTap: (item) => _handleMenuItemTap(context, item, controller),
                  ),
                  const SizedBox(height: 24),

                  // ── Centered Sign Out Action ──────────────────────────────────
                  Center(
                    child: SizedBox(
                      width: double.infinity,
                      height: 48,
                      child: OutlinedButton(
                        onPressed: () => _showLogoutDialog(context),
                        style: OutlinedButton.styleFrom(
                          backgroundColor: const Color(0xFFFEECEC),
                          side: const BorderSide(color: Color(0xFFFFCDD2)),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          mainAxisSize: MainAxisSize.min,
                          children: const [
                            Icon(
                              Icons.logout_rounded,
                              color: ProfileColors.emergencyRed,
                              size: 19,
                            ),
                            SizedBox(width: 8),
                            Text(
                              'Sign Out',
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                color: ProfileColors.emergencyRed,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 28),
                ],
              ),
            ),
          ),
        ),
      ),
      bottomNavigationBar: const ProfileBottomNav(),
    );
  }

  // ── Bottom Sheet Modals & Handlers ─────────────────────────────────────────

  static void _showContributionFilter(BuildContext context) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Filter Contributions',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: ProfileColors.mainText,
              ),
            ),
            const SizedBox(height: 12),
            _filterTile(ctx, 'Lifetime (All time)', isSelected: true),
            _filterTile(ctx, 'This Year (2026)', isSelected: false),
            _filterTile(ctx, 'Past 30 Days', isSelected: false),
          ],
        ),
      ),
    );
  }

  static Widget _filterTile(BuildContext context, String title, {required bool isSelected}) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(
        title,
        style: TextStyle(
          color: isSelected ? ProfileColors.primaryBlue : ProfileColors.mainText,
          fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
        ),
      ),
      trailing: isSelected
          ? const Icon(Icons.check_circle, color: ProfileColors.primaryBlue)
          : null,
      onTap: () => Navigator.pop(context),
    );
  }

  static void _showEditProfileSheet(
    BuildContext context,
    ProfileController controller,
  ) {
    final nameCtrl =
        TextEditingController(text: controller.userProfile.fullName);
    final phoneCtrl =
        TextEditingController(text: controller.userProfile.phone);
    final emailCtrl =
        TextEditingController(text: controller.userProfile.email);
    final locationCtrl =
        TextEditingController(text: controller.userProfile.location);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 20,
          right: 20,
          top: 20,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Edit Profile',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: ProfileColors.mainText,
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.pop(ctx),
                ),
              ],
            ),
            const SizedBox(height: 12),
            _buildTextField('Full Name', nameCtrl, Icons.person_outline),
            const SizedBox(height: 12),
            _buildTextField('Email Address', emailCtrl, Icons.mail_outline),
            const SizedBox(height: 12),
            _buildTextField('Phone Number', phoneCtrl, Icons.phone_outlined),
            const SizedBox(height: 12),
            _buildTextField('Location', locationCtrl, Icons.location_on_outlined),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              height: 48,
              child: ElevatedButton(
                onPressed: () {
                  controller.updateProfile(
                    fullName: nameCtrl.text.trim(),
                    email: emailCtrl.text.trim(),
                    phone: phoneCtrl.text.trim(),
                    location: locationCtrl.text.trim(),
                  );
                  Navigator.pop(ctx);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Profile information updated successfully'),
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: ProfileColors.primaryBlue,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text(
                  'Save Changes',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  static Widget _buildTextField(
    String label,
    TextEditingController controller,
    IconData icon,
  ) {
    return TextField(
      controller: controller,
      decoration: InputDecoration(
        labelText: label,
        prefixIcon: Icon(icon, color: ProfileColors.primaryBlue, size: 20),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ProfileColors.divider),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ProfileColors.divider),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: ProfileColors.primaryBlue, width: 1.5),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      ),
    );
  }

  static void _showAllAchievementsSheet(
    BuildContext context,
    List<Achievement> achievements,
  ) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => DraggableScrollableSheet(
        initialChildSize: 0.65,
        maxChildSize: 0.9,
        minChildSize: 0.4,
        expand: false,
        builder: (_, scrollController) => Padding(
          padding: const EdgeInsets.all(20),
          child: ListView(
            controller: scrollController,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'All Achievements',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: ProfileColors.mainText,
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              ...achievements.map((a) {
                return Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: a.isUnlocked
                        ? ProfileColors.cardBackground
                        : const Color(0xFFF8FAFC),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: a.isUnlocked
                          ? ProfileColors.divider
                          : const Color(0xFFE2E8F0),
                    ),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: a.isUnlocked
                              ? ProfileColors.lightBlue
                              : const Color(0xFFECEFF1),
                          shape: BoxShape.circle,
                        ),
                        child: Icon(
                          a.icon,
                          color: a.isUnlocked
                              ? ProfileColors.primaryBlue
                              : ProfileColors.secondaryText,
                          size: 22,
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              a.title,
                              style: TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w700,
                                color: a.isUnlocked
                                    ? ProfileColors.mainText
                                    : ProfileColors.secondaryText,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              a.description,
                              style: const TextStyle(
                                fontSize: 12,
                                color: ProfileColors.secondaryText,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: a.isUnlocked
                              ? const Color(0xFFE8F5E9)
                              : const Color(0xFFECEFF1),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          a.isUnlocked ? 'Unlocked' : 'Locked',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: a.isUnlocked
                                ? ProfileColors.success
                                : ProfileColors.secondaryText,
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              }),
            ],
          ),
        ),
      ),
    );
  }

  static void _handleMenuItemTap(
    BuildContext context,
    AccountMenuItem item,
    ProfileController controller,
  ) {
    if (item.isDestructive || item.title == 'Log Out') {
      _showLogoutDialog(context);
      return;
    }

    if (item.routeName != null) {
      Navigator.pushNamed(context, item.routeName!);
      return;
    }

    // Interactive modal sheet for menu items without dedicated top-level routes
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: ProfileColors.softBlue,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(
                    item.icon,
                    size: 20,
                    color: ProfileColors.primaryBlue,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.title,
                        style: const TextStyle(
                          fontSize: 16.5,
                          fontWeight: FontWeight.w700,
                          color: ProfileColors.mainText,
                        ),
                      ),
                      Text(
                        item.subtitle,
                        style: const TextStyle(
                          fontSize: 12,
                          color: ProfileColors.secondaryText,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: () => Navigator.pop(ctx),
                ),
              ],
            ),
            const SizedBox(height: 16),
            if (item.title == 'Personal Information') ...[
              _buildInfoRow('Full Name', controller.userProfile.fullName),
              _buildInfoRow('Email', controller.userProfile.email),
              _buildInfoRow('Phone', controller.userProfile.phone),
              _buildInfoRow('Location', controller.userProfile.location),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    _showEditProfileSheet(context, controller);
                  },
                  style: OutlinedButton.styleFrom(
                    foregroundColor: ProfileColors.primaryBlue,
                    side: const BorderSide(color: ProfileColors.primaryBlue),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: const Text('Edit Details'),
                ),
              ),
            ] else if (item.title == 'Emergency Contacts') ...[
              const Text(
                'Trusted contacts receive immediate SMS & distress broadcast coordinates during an SOS trigger.',
                style: TextStyle(fontSize: 13, color: ProfileColors.secondaryText),
              ),
              const SizedBox(height: 12),
              _buildContactTile('District Emergency Control', '1077', isDefault: true),
              _buildContactTile('State Disaster Response (SDRF)', '1070', isDefault: true),
              _buildContactTile('Primary Contact (Family)', controller.userProfile.phone),
            ] else if (item.title == 'Saved Locations') ...[
              _buildLocationTile('Home', controller.userProfile.location, Icons.home_outlined),
              _buildLocationTile('Office / Work', 'Civil Lines, Meerut', Icons.work_outline),
              _buildLocationTile('Safe Zone / Shelter', 'Sports Stadium Emergency Shelter', Icons.shield_outlined),
            ] else if (item.title == 'Language Settings') ...[
              _buildLanguageOption(ctx, 'English (US)', isSelected: true),
              _buildLanguageOption(ctx, 'हिन्दी (Hindi)', isSelected: false),
              _buildLanguageOption(ctx, 'বাংলা (Bengali)', isSelected: false),
              _buildLanguageOption(ctx, 'తెలుగు (Telugu)', isSelected: false),
            ] else ...[
              Text(
                '${item.title} settings and information are active. Emergency helpline and automated offline safety protocols are currently running.',
                style: const TextStyle(fontSize: 13, color: ProfileColors.secondaryText),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.pop(ctx),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: ProfileColors.primaryBlue,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: const Text('Understood'),
                ),
              ),
            ],
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }

  static void _showLogoutDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Row(
          children: const [
            Icon(Icons.logout_rounded, color: ProfileColors.emergencyRed, size: 24),
            SizedBox(width: 10),
            Text(
              'Log Out',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: ProfileColors.mainText,
              ),
            ),
          ],
        ),
        content: const Text(
          'Are you sure you want to log out of your account on this device?\n\nYour emergency distress settings and pending offline reports will be retained.',
          style: TextStyle(color: ProfileColors.secondaryText, fontSize: 13.5, height: 1.3),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text(
              'Cancel',
              style: TextStyle(color: ProfileColors.secondaryText, fontWeight: FontWeight.w600),
            ),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('You have been logged out.'),
                  behavior: SnackBarBehavior.floating,
                ),
              );
              Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: ProfileColors.emergencyRed,
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            child: const Text('Log Out', style: TextStyle(fontWeight: FontWeight.w700)),
          ),
        ],
      ),
    );
  }

  static Widget _buildInfoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: ProfileColors.secondaryText, fontSize: 13)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w600, color: ProfileColors.mainText, fontSize: 13)),
        ],
      ),
    );
  }

  static Widget _buildContactTile(String title, String phone, {bool isDefault = false}) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: ProfileColors.cardBackground,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: ProfileColors.divider),
      ),
      child: Row(
        children: [
          const Icon(Icons.phone_in_talk, size: 18, color: ProfileColors.primaryBlue),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: ProfileColors.mainText)),
                Text(phone, style: const TextStyle(fontSize: 12, color: ProfileColors.secondaryText)),
              ],
            ),
          ),
          if (isDefault)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                color: ProfileColors.lightBlue,
                borderRadius: BorderRadius.circular(6),
              ),
              child: const Text('Helpline', style: TextStyle(fontSize: 10, color: ProfileColors.primaryBlue, fontWeight: FontWeight.w600)),
            ),
        ],
      ),
    );
  }

  static Widget _buildLocationTile(String label, String address, IconData icon) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: ProfileColors.cardBackground,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: ProfileColors.divider),
      ),
      child: Row(
        children: [
          Icon(icon, size: 20, color: ProfileColors.primaryBlue),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: ProfileColors.mainText)),
                Text(address, style: const TextStyle(fontSize: 12, color: ProfileColors.secondaryText)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  static Widget _buildLanguageOption(BuildContext ctx, String language, {required bool isSelected}) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      dense: true,
      title: Text(
        language,
        style: TextStyle(
          color: isSelected ? ProfileColors.primaryBlue : ProfileColors.mainText,
          fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
        ),
      ),
      trailing: isSelected
          ? const Icon(Icons.check, color: ProfileColors.primaryBlue, size: 18)
          : null,
      onTap: () => Navigator.pop(ctx),
    );
  }
}
