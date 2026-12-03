import 'package:flutter/material.dart';

import '../models/profile_models.dart';

class LockedAchievements extends StatelessWidget {
  const LockedAchievements({super.key});

  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 4),
          child: Text(
            'Achievements',
            style: Theme.of(context).textTheme.titleLarge,
          ),
        ),
        for (final achievement in Achievement.defaults())
          ListTile(
            leading: const Icon(Icons.lock_outline),
            title: Text(achievement.title),
            subtitle: const Text('Locked'),
          ),
      ],
    ),
  );
}
