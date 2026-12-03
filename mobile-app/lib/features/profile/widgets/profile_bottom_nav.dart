import 'package:flutter/material.dart';

import '../../report_emergency/open_sos_report.dart';
import '../../../core/theme/app_colors.dart';

enum CitizenDestination {
  home('/', 'Home', Icons.home_outlined),
  map('/map', 'Map', Icons.map_outlined),
  sos(null, 'Emergency', Icons.warning_amber_rounded),
  alerts('/alerts', 'Alerts', Icons.notifications_outlined),
  profile('/profile', 'Profile', Icons.person_outline_rounded);

  const CitizenDestination(this.route, this.label, this.icon);

  final String? route;
  final String label;
  final IconData icon;
}

class CitizenNavigation extends StatelessWidget {
  const CitizenNavigation({super.key, required this.current});

  final CitizenDestination current;

  void _open(BuildContext context, CitizenDestination destination) {
    if (destination == current) return;
    if (destination == CitizenDestination.sos) {
      openSosReport(context);
      return;
    }
    final navigator = Navigator.of(context);
    navigator.popUntil((route) => route.isFirst);
    if (destination != CitizenDestination.home) {
      navigator.pushNamed(destination.route!);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Color(0xFFD9E4F3))),
      ),
      child: NavigationBar(
        selectedIndex: current.index,
        onDestinationSelected: (index) =>
            _open(context, CitizenDestination.values[index]),
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        backgroundColor: const Color(0xFFF8FAFF),
        surfaceTintColor: Colors.transparent,
        indicatorColor: const Color(0xFFDDEAFF),
        height: 66,
        destinations: [
          for (final destination in CitizenDestination.values)
            NavigationDestination(
              icon: Icon(
                destination.icon,
                color: destination == CitizenDestination.sos
                    ? AppColors.primary
                    : const Color(0xFF526681),
              ),
              selectedIcon: Icon(
                destination.icon,
                color: const Color(0xFF164780),
              ),
              label: destination.label,
              tooltip: destination == CitizenDestination.sos ? 'SOS' : null,
            ),
        ],
      ),
    );
  }
}
