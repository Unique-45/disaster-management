import 'package:flutter/material.dart';

import 'citizen_scaffold.dart';

class CitizenPage extends StatelessWidget {
  const CitizenPage({super.key, required this.children, this.onRefresh});

  final List<Widget> children;
  final RefreshCallback? onRefresh;

  @override
  Widget build(BuildContext context) {
    final list = ListView.separated(
      physics: onRefresh == null ? null : const AlwaysScrollableScrollPhysics(),
      padding: CitizenScaffold.pageInsets,
      itemCount: children.length,
      separatorBuilder: (_, _) => const SizedBox(height: 14),
      itemBuilder: (_, index) => children[index],
    );
    return onRefresh == null
        ? list
        : RefreshIndicator(onRefresh: onRefresh!, child: list);
  }
}
