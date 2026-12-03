import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import FusionUI

import GeneralBizUI
import Export
Item {
    id: root
    anchors.fill: parent

    property ExportFinishPublishShareFinishBottomViewModel viewModel: ExportFinishPublishShareFinishBottomViewModel{}

    // 发布完成的控制栏
    VETextButton {
        anchors.verticalCenter: parent.verticalCenter
        anchors.right: cancelBtn.left
        anchors.rightMargin: 8
        type: VECType.VETextButton_primary
        title: i18n.tr("pc_open_folder")
        width: 72
        height: 20
        visible: !LVSystemInfo.isIOS && (!appContext.isEnterpriseEdition || !root.viewModel.isUploadToEnterprise)

        onClicked: {
            if (!root.viewModel.openExportFileFolder()) {
                root.viewModel.showFileNotExistTip()
            }
            root.viewModel.exportFinishPageActionBuried("open_folder")
        }
    }

    // open folder from photos
    LVButton {
        visible: LVSystemInfo.isIOS
        anchors.verticalCenter: parent.verticalCenter
        anchors.right: cancelBtn.left
        anchors.rightMargin: 8
        iconUrl: "qrc:/Export/resources/ios_photos.svg"
        text: i18n.tr("pc_ipad_open_photos")

        onClicked: {
            if (!root.viewModel.openExportFolderInPhotos()) {
                root.viewModel.showFileNotExistTip()
            }
            root.viewModel.exportFinishPageActionBuried("open_photos_folder")
        }
    }

    VETextButton {
        id: cancelBtn
        Accessible.name: "ShareSucceedCloseBtn"
        Text {
            Accessible.description: "ShareSucceedCloseBtn"
        }
        type: VECType.VETextButton_secondary1
        anchors.verticalCenter: parent.verticalCenter
        anchors.right: parent.right
        width: 72
        height: 20
        title: i18n.tr("closure")

        onClicked: {
            root.viewModel.exportFinishPageActionBuried("close")
            root.Window.window.close()
        }
    }
}
