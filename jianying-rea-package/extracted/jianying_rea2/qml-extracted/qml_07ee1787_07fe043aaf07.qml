import QtQuick
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import VECreator
import VEUpdate

LVWindow {
    id: root

    property int contentPageIndex: 0
    property alias updateInfoView: updateInfoViewUI
    property alias updatingView: updatingViewUI

    title: i18n.tr("pc_new_version_update")
    deleteOnClose: false
    fixedWidth: contentItem.width
    fixedHeight: contentItem.height + titleBar.height
    interceptClose: true
    showable: !AutoTestConfig.closePopup

    LVWindow.TitleBar {
        id: titleBar
    }

    Item {
        id: contentItem
        y: titleBar.height
        width: updatingViewUI.visible ? updatingViewUI.width : updateInfoViewUI.width
        height: updatingViewUI.visible ? updatingViewUI.height : updateInfoViewUI.height
        UpdateInfoViewUI {
            visible: contentPageIndex === 0
            id: updateInfoViewUI
        }
        UpdatingViewUI {
            visible: contentPageIndex === 1
            id: updatingViewUI
        }
    }
}