import 'package:flutter/material.dart';

import '../models/profile_models.dart';
import '../theme/profile_colors.dart';

/// Top header section of the Profile page.
class ProfileHeader extends StatelessWidget {
  final UserProfile profile;
  final VoidCallback onEditProfile;
  final VoidCallback? onNotificationsTap;
  final VoidCallback? onSettingsTap;

  const ProfileHeader({
    super.key,
    required this.profile,
    required this.onEditProfile,
    this.onNotificationsTap,
    this.onSettingsTap,
  });

  @override
  Widget build(BuildContext context) {
    final canPop = Navigator.canPop(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // ── Top Bar ──────────────────────────────────────────────────────────
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            if (canPop) ...[
              Semantics(
                button: true,
                label: 'Back',
                child: InkWell(
                  onTap: () => Navigator.of(context).maybePop(),
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: 38,
                    height: 38,
                    margin: const EdgeInsets.only(right: 10),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: ProfileColors.divider),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x06000000),
                          blurRadius: 6,
                          offset: Offset(0, 2),
                        ),
                      ],
                    ),
                    child: const Icon(
                      Icons.arrow_back_ios_new_rounded,
                      size: 16,
                      color: ProfileColors.mainText,
                    ),
                  ),
                ),
              ),
            ],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: const [
                  Text(
                    'Profile',
                    style: TextStyle(
                      fontSize: 26,
                      fontWeight: FontWeight.w800,
                      color: ProfileColors.mainText,
                      letterSpacing: -0.4,
                    ),
                  ),
                  SizedBox(height: 2),
                  Text(
                    'Manage your account and safety',
                    style: TextStyle(
                      fontSize: 13,
                      color: ProfileColors.secondaryText,
                      fontWeight: FontWeight.w400,
                    ),
                  ),
                ],
              ),
            ),
            // Notification icon button with unread dot
            _HeaderActionButton(
              icon: Icons.notifications_none_rounded,
              label: 'Notifications',
              hasBadge: true,
              onTap: onNotificationsTap ??
                  () => Navigator.pushNamed(context, '/alerts'),
            ),
            const SizedBox(width: 10),
            // Settings icon button
            _HeaderActionButton(
              icon: Icons.settings_outlined,
              label: 'Settings',
              onTap: onSettingsTap ??
                  () => Navigator.pushNamed(context, '/settings'),
            ),
          ],
        ),
        const SizedBox(height: 16),

        // ── User Profile Card ────────────────────────────────────────────────
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: ProfileColors.cardBackground,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: ProfileColors.divider),
            boxShadow: const [
              BoxShadow(
                color: Color(0x08000000),
                blurRadius: 12,
                offset: Offset(0, 4),
              ),
            ],
          ),
          child: Stack(
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  // Circular Avatar
                  _AvatarView(profile: profile),
                  const SizedBox(width: 14),

                  // User details column
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Name + Verified badge
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                profile.fullName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: ProfileColors.mainText,
                                  letterSpacing: -0.2,
                                ),
                              ),
                            ),
                            if (profile.isVerified) ...[
                              const SizedBox(width: 6),
                              const Icon(
                                Icons.verified,
                                color: Color(0xFF1E88E5),
                                size: 19,
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 6),

                        // Email
                        _InfoRow(
                          icon: Icons.mail_outline_rounded,
                          text: profile.email,
                        ),
                        const SizedBox(height: 3),

                        // Phone
                        _InfoRow(
                          icon: Icons.phone_outlined,
                          text: profile.phone,
                        ),
                        const SizedBox(height: 3),

                        // Location
                        _InfoRow(
                          icon: Icons.location_on_outlined,
                          text: profile.location,
                        ),
                      ],
                    ),
                  ),
                ],
              ),

              // Edit Profile pill button in top right
              Positioned(
                top: 0,
                right: 0,
                child: Semantics(
                  button: true,
                  label: 'Edit Profile',
                  child: InkWell(
                    onTap: onEditProfile,
                    borderRadius: BorderRadius.circular(20),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 11,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFEBF3FC),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: const Color(0xFFD6E4F5),
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: const [
                          Icon(
                            Icons.edit_outlined,
                            size: 13,
                            color: ProfileColors.primaryBlue,
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Edit Profile',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: ProfileColors.primaryBlue,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

// ── Sub-widgets ──────────────────────────────────────────────────────────────

class _AvatarView extends StatelessWidget {
  final UserProfile profile;

  const _AvatarView({required this.profile});

  @override
  Widget build(BuildContext context) {
    const double size = 76;

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(
          color: const Color(0xFFE5EDF7),
          width: 2.5,
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x10000000),
            blurRadius: 8,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: ClipOval(
        child: profile.avatarUrl != null && profile.avatarUrl!.isNotEmpty
            ? Image.network(
                profile.avatarUrl!,
                width: size,
                height: size,
                fit: BoxFit.cover,
                errorBuilder: (context, error, stackTrace) =>
                    _FallbackAvatar(profile: profile),
                loadingBuilder: (context, child, progress) {
                  if (progress == null) return child;
                  return Container(
                    color: ProfileColors.lightBlue,
                    alignment: Alignment.center,
                    child: const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: ProfileColors.primaryBlue,
                      ),
                    ),
                  );
                },
              )
            : _FallbackAvatar(profile: profile),
      ),
    );
  }
}

class _FallbackAvatar extends StatelessWidget {
  final UserProfile profile;

  const _FallbackAvatar({required this.profile});

  @override
  Widget build(BuildContext context) {
    return Container(
      color: ProfileColors.primaryBlue,
      alignment: Alignment.center,
      child: Text(
        profile.initials,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 24,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String text;

  const _InfoRow({required this.icon, required this.text});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(
          icon,
          size: 14,
          color: ProfileColors.secondaryText,
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            text,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 12.5,
              color: ProfileColors.secondaryText,
              fontWeight: FontWeight.w400,
            ),
          ),
        ),
      ],
    );
  }
}

class _HeaderActionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool hasBadge;
  final VoidCallback onTap;

  const _HeaderActionButton({
    required this.icon,
    required this.label,
    this.hasBadge = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: label,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
            color: Colors.white,
            shape: BoxShape.circle,
            border: Border.all(color: ProfileColors.divider),
            boxShadow: const [
              BoxShadow(
                color: Color(0x08000000),
                blurRadius: 8,
                offset: Offset(0, 2),
              ),
            ],
          ),
          child: Stack(
            alignment: Alignment.center,
            children: [
              Icon(
                icon,
                color: ProfileColors.mainText,
                size: 21,
              ),
              if (hasBadge)
                Positioned(
                  top: 9,
                  right: 9,
                  child: Container(
                    width: 7,
                    height: 7,
                    decoration: const BoxDecoration(
                      color: Color(0xFFEF4444),
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
