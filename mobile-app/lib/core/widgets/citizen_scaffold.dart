import 'package:flutter/material.dart';

class CitizenScaffold extends StatelessWidget {
  const CitizenScaffold({
    super.key,
    required this.body,
    this.appBar,
    this.bottomNavigationBar,
  });

  static const contentWidth = 800.0;
  static const pageInsets = EdgeInsets.fromLTRB(16, 16, 16, 28);

  final Widget body;
  final CitizenAppBar? appBar;
  final Widget? bottomNavigationBar;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [Color(0xFFE4EEFE), Color(0xFFF4F7FC), Color(0xFFF4F7FC)],
        stops: [0, .44, 1],
      ),
    ),
    child: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: contentWidth),
        child: Scaffold(
          backgroundColor: Colors.transparent,
          appBar: appBar,
          body: SafeArea(top: appBar == null, child: body),
          bottomNavigationBar: bottomNavigationBar,
        ),
      ),
    ),
  );
}

class CitizenAppBar extends StatelessWidget implements PreferredSizeWidget {
  const CitizenAppBar({
    super.key,
    required this.title,
    this.actions,
    this.bottom,
    this.onBack,
  });

  final Widget title;
  final List<Widget>? actions;
  final PreferredSizeWidget? bottom;
  final VoidCallback? onBack;

  static const _height = 64.0;
  static const _ink = Color(0xFF14274C);
  static final _actionStyle = IconButton.styleFrom(
    backgroundColor: const Color(0xFFF3F8FF),
    foregroundColor: const Color(0xFF164780),
    disabledBackgroundColor: const Color(0xFFE9EFF8),
    disabledForegroundColor: const Color(0xFF6E7E96),
    minimumSize: const Size.square(48),
    fixedSize: const Size.square(48),
    side: const BorderSide(color: Color(0xFFD2DFF1)),
  );

  @override
  Size get preferredSize =>
      Size.fromHeight(_height + (bottom?.preferredSize.height ?? 0));

  @override
  Widget build(BuildContext context) {
    final canPop = ModalRoute.of(context)?.impliesAppBarDismissal ?? false;
    return IconButtonTheme(
      data: IconButtonThemeData(style: _actionStyle),
      child: AppBar(
        toolbarHeight: _height,
        centerTitle: true,
        backgroundColor: const Color(0xFFF8FAFF),
        surfaceTintColor: Colors.transparent,
        foregroundColor: _ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        shape: const Border(bottom: BorderSide(color: Color(0xFFD9E4F3))),
        automaticallyImplyLeading: false,
        leadingWidth: 64,
        leading: onBack == null && !canPop
            ? null
            : Center(
                child: CitizenHeaderButton(
                  icon: Icons.arrow_back_rounded,
                  tooltip: MaterialLocalizations.of(context).backButtonTooltip,
                  onPressed: onBack ?? () => Navigator.maybePop(context),
                ),
              ),
        title: DefaultTextStyle.merge(
          maxLines: 2,
          textAlign: TextAlign.center,
          overflow: TextOverflow.ellipsis,
          child: title,
        ),
        titleTextStyle: Theme.of(
          context,
        ).textTheme.titleLarge?.copyWith(color: _ink, height: 1.16),
        actionsPadding: const EdgeInsetsDirectional.only(end: 8),
        actions: actions,
        bottom: bottom,
      ),
    );
  }
}

class CitizenHeaderButton extends StatelessWidget {
  const CitizenHeaderButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: tooltip,
    onPressed: onPressed,
    icon: Icon(icon, size: 22),
  );
}
