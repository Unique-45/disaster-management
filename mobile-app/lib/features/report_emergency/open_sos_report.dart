import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../home/home_controller.dart';
import 'report_emergency_controller.dart';
import 'report_emergency_screen.dart';

Future<void> openSosReport(BuildContext context) async {
  if (ModalRoute.of(context)?.isCurrent == false) return;
  final home = context.read<HomeController>();
  final form = context.read<ReportEmergencyController>();
  if (home.isSubmittingQuickSos || form.isSubmitting) return;

  final elapsed = home.startSosElapsed();
  form.reset(sharedSos: true);
  await Navigator.of(context).push<void>(
    PageRouteBuilder<void>(
      transitionDuration: Duration.zero,
      reverseTransitionDuration: Duration.zero,
      pageBuilder: (_, _, _) => ReportEmergencyScreen(sosElapsed: elapsed),
    ),
  );
}
