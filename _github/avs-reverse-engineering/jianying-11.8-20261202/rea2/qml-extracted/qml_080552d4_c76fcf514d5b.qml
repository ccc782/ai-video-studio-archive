	import QtQuick
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
QtObject {
    id: root
    // 自动备份设置弹窗
    function showSettingDialogConfig(dialogConfig, parentWin) {
        const dialogCom = Qt.createComponent("qrc:/GeneralBiz/cloud_auto_backup/CloudAutoBackupSettingDialog.qml");
        if (dialogCom.status !== Component.Ready) return;
        const dialog = dialogCom.createObject(parentWin, dialogConfig);
        if (!dialog) return;
        dialog.saved.connect(function() {
            if (CloudAutoBackupManager.settings.hasSetUp) return;
            VEUtils.singleShot(50, function() {
                VEUtils.backupUtils.showSuccessView(parentWin)
            });
        })
        dialog.transientParent = parentWin;
        dialog.showInCenterOf(dialog.transientParent);
    }
    function showSettingDialog(parentWin) {
        root.showSettingDialogConfig({
            mainTitle: i18n.tr("pc_backup_auto"),
            subTitle: i18n.tr("pc_cloud_auto_upload_frame_title"),
            confirmButtonText: i18n.tr("pc_sharereview_save_setting"),
            cancelButtonText: i18n.tr("cancel"),
            showExpandMore: false,
            enterFrom: "app_network_change_settings",
        }, parentWin)
    }
    // 自动备份开启成功弹窗
    function showSuccessView(parentWin) {
        const dialogCom = Qt.createComponent("qrc:/GeneralBiz/cloud_auto_backup/CloudAutoBackupSuccessView.qml");
        if (dialogCom.status === Component.Ready) {
            const dialog = dialogCom.createObject(parentWin, {
                mainText: i18n.tr("pc_cloud_auto_upload_success_title").arg(`<font color="${LVColor.State_Warning_Default}">${CloudAutoBackupManager.settings.freeQuota}</font>`),
                subText: i18n.tr("pc_cloud_auto_upload_success_text"),
                confirmBtnText: i18n.tr("i_know"),
                enterFrom: "current_device_open_auto_upload",
            });
            if (dialog) {
                dialog.closing.connect(function() {
                    HomePageViewModel.showAutoBackupGuide = true;
                });
                dialog.transientParent = parentWin;
                dialog.showInCenterOf(dialog.transientParent);
            }
        }
    }
}
