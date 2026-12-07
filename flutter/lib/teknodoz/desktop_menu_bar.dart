// flutter/lib/teknodoz/desktop_menu_bar.dart
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:window_manager/window_manager.dart';

import '../common.dart';
import '../desktop/pages/desktop_setting_page.dart';
import 'update_check.dart';

/// Classic "Dosya / Düzen / Yardım" menu bar for the desktop home window.
class TeknodozDesktopMenuBar extends StatelessWidget {
  const TeknodozDesktopMenuBar({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.bodyMedium;
    return Container(
      height: 30,
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: Theme.of(context).dividerColor)),
      ),
      child: Row(
        children: [
          MenuBar(
            style: const MenuStyle(
              elevation: WidgetStatePropertyAll(0),
              backgroundColor: WidgetStatePropertyAll(Colors.transparent),
              padding: WidgetStatePropertyAll(EdgeInsets.zero),
            ),
            children: [
              SubmenuButton(
                menuChildren: [
                  _item('Ayarlar', Icons.settings,
                      () => DesktopSettingPage.switch2page(SettingsTabKey.general)),
                  _item('Ağ ayarları', Icons.lan,
                      () => DesktopSettingPage.switch2page(SettingsTabKey.network)),
                  _item('Güvenlik ve parola', Icons.security,
                      () => DesktopSettingPage.switch2page(SettingsTabKey.safety)),
                  const Divider(height: 1),
                  _item('Çıkış', Icons.exit_to_app, () => windowManager.close()),
                ],
                child: Text('Dosya', style: style),
              ),
              SubmenuButton(
                menuChildren: [
                  _item('Kimliğimi kopyala', Icons.copy, () {
                    Clipboard.setData(
                        ClipboardData(text: gFFI.serverModel.serverId.text));
                    showToast('Kimlik kopyalandı');
                  }),
                  _item('Parolayı kopyala', Icons.key, () {
                    Clipboard.setData(
                        ClipboardData(text: gFFI.serverModel.serverPasswd.text));
                    showToast('Parola kopyalandı');
                  }),
                ],
                child: Text('Düzen', style: style),
              ),
              SubmenuButton(
                menuChildren: [
                  _item('Güncellemeleri denetle', Icons.system_update,
                      () => checkTeknodozUpdateManually(context)),
                  const Divider(height: 1),
                  _item('Teknodoz Remote web sitesi', Icons.public,
                      () => _open(kTeknodozSite)),
                  _item('Tarayıcıdan bağlan', Icons.language,
                      () => _open('$kTeknodozSite/web/')),
                  _item('Kaynak kodu (GitHub)', Icons.code,
                      () => _open('https://github.com/izmgamestudios/teknodoz-remote')),
                  const Divider(height: 1),
                  _item('Hakkında ve emeği geçenler', Icons.info_outline,
                      () => showTeknodozAbout(context)),
                ],
                child: Text('Yardım', style: style),
              ),
            ],
          ),
          const Spacer(),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Text('Teknodoz Remote v$kTeknodozVersion',
                style: Theme.of(context).textTheme.bodySmall),
          ),
        ],
      ),
    );
  }

  static Widget _item(String label, IconData icon, VoidCallback onPressed) {
    return MenuItemButton(
      leadingIcon: Icon(icon, size: 18),
      onPressed: onPressed,
      child: Text(label),
    );
  }
}

void _open(String url) =>
    launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);

void showTeknodozAbout(BuildContext context) {
  showDialog(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Row(children: [
        Image.asset('assets/icon.png', width: 32, height: 32),
        const SizedBox(width: 10),
        const Text('Teknodoz Remote'),
      ]),
      content: SizedBox(
        width: 380,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Sürüm $kTeknodozVersion (build $kTeknodozBuild)'),
            const SizedBox(height: 12),
            const Text('Geliştiren: Hüseyin Bayer · IZM Game Studios'),
            const Text('Sunucu: rustdesk.ortakofis.org (self-hosted)'),
            const SizedBox(height: 12),
            const Text(
                'Açık kaynak RustDesk (AGPL-3.0) üzerine kuruludur. '
                'RustDesk ekibine ve katkıcılarına teşekkürler.'),
            const SizedBox(height: 8),
            InkWell(
              onTap: () => _open('https://github.com/izmgamestudios/teknodoz-remote'),
              child: const Text('Kaynak kodu: github.com/izmgamestudios/teknodoz-remote',
                  style: TextStyle(decoration: TextDecoration.underline)),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.of(ctx).pop(), child: const Text('Kapat')),
      ],
    ),
  );
}
