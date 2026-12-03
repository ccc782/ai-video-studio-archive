Jimport QtQuick
import FusionUI

import GeneralBizUI
import Export
Item {
    id: root
    anchors.fill: parent

    property ExportBatchFinishBottomViewModel viewModel: ExportBatchFinishBottomViewModel{}

    // 批量导出成功
    VETextButton {
        anchors.verticalCenter: parent.verticalCenter
        anchors.right: !openDraftBtn.visible ? cancelBtn.left : openDraftBtn.left
        anchors.rightMargin: 8
        type: VECType.VETextButton_primary
        title: i18n.tr("pc_open_folder")
        width: 72
        height: 20
        visible: (!appContext.isEnterpriseEdition || !root.viewModel.isUploadToEnterprise) && root.viewModel.clipsSuccessCount > 0

        onClicked: {
            if (!root.viewModel.openExportFileFolder()) {
                root.viewModel.showFileNotExistTip();
            }
        }
    }
    VETextButton {
        id: openDraftBtn
        visible: viewModel.hasOpenDraftBtn()
        type: VECType.VETextButton_secondary1
        anchors.verticalCenter: parent.verticalCenter
        anchors.right: cancelBtn.left
        anchors.rightMargin: 8
        width: 72
        height: 20
        title: i18n.tr("pc_backend_export_editor_export_open")
        onClicked: {
            root.Window.window.close()
            root.viewModel.openDraft()
        }
    }

    VETextButton {
        id: cancelBtn
        Accessible.name: "ExportSucceedCloseBtn"
        Text {
            Accessible.description: "ExportSucceedCloseBtn"
        }
        type: VECType.VETextButton_secondary1
        anchors.verticalCenter: parent.verticalCenter
        anchors.right: parent.right
        width: 72
        height: 20
        title: i18n.tr("closure")

        onClicked: {
            root.viewModel.close()
            root.Window.window.close()
        }
    }
}
