oimport QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import MaterialPanel
import FunctionPanel
import VECreator
import VipBiz

Item {
    id:root
    property VideoBeautyPresetItemViewModel viewModel : null
    signal itemClick()
    signal itemClickRemove()
    signal exportOfficialClicked()

    // 鼠标右键响应
    MouseArea {
        id: rightMouseArea
        enabled: viewModel.id != ""
        acceptedButtons: Qt.RightButton
        anchors.fill: parent
        onClicked: {
            rightMenu.popup()
        }
    }

    VEGridItemButton {
        id: itemBtn
        anchors.fill: parent
        title: viewModel.title
        iconUrl: viewModel.iconUrl
        selected: viewModel.selected
        imageFillMode: Image.PreserveAspectCrop
        onClick: {
            root.itemClick();
        }
    }

    VipIcon {
        id: vipLogo
        isVip: viewModel.isVip
        anchors {
            right: parent.right
            rightMargin: 4
            top: parent.top
            topMargin: 4
        }
    }

    LVMenu {
        id: rightMenu
        modal: true
        enabled: viewModel? !viewModel.isOfficial : true
        LVMenuItem {
            id: renameAction
            text: i18n.tr("pc_retouch_rename_preset")
            onTriggered: {
                if (viewModel) {
                    viewModel.rename()
                }
            }
        }

        LVMenuItem {
            text: i18n.tr("pc_retouch_delete_preset_btn")
            onTriggered: {
                root.itemClickRemove();
            }
        }

        LVMenuItem {
            visible: viewModel ? viewModel.canExportOfficial : false
            text: "导出官方协议"
            onTriggered: {
                root.exportOfficialClicked();
            }
        }
    }
}

