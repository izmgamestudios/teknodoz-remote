// flutter/lib/teknodoz/devices_page.dart
import 'package:flutter/material.dart';

import '../common/widgets/peer_tab_page.dart';
import '../mobile/pages/home_page.dart';

/// "Cihazlarım" tab: recent, favorite and discovered devices in one place.
class DevicesPage extends StatelessWidget implements PageShape {
  DevicesPage({Key? key}) : super(key: key);

  @override
  final title = 'Cihazlarım';

  @override
  final icon = const Icon(Icons.devices);

  @override
  final List<Widget> appBarActions = const [];

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.symmetric(horizontal: 12),
      child: PeerTabPage(),
    );
  }
}
