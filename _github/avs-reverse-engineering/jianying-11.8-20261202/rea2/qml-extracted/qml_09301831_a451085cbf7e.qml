=import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import VipBiz
LVModalDialog {
    id: root
    height: 164
    width: 338
    color: LVColor.Black1
    movable: false
    showCloseBtn: true
    modality: Qt.ApplicationModal
    property bool self_close: true
    Component.onCompleted: {
        HomePageViewModel.sendDraftTranferVipGuideEvent("show")
    }
    onClosing: {
        if (root.self_close)
            HomePageViewModel.sendDraftTranferVipGuideEvent("cancel")
    }

    RowLayout {
        id: titleLayout
        anchors {
            top: parent.top
            topMargin: 32
            left: parent.left
            leftMargin: 24
        }

        Text {
            text: i18n.tr("open_pc_transfer")
            width: implicitWidth
            height: 22
            color: LVColor.White0
            font: LVFont.H5Headline16
        }
        VipTierIcon {
            requiredVipTier: VipIconType.SVIP
        }

        Text {
            text: ","
            width: implicitWidth
            height: 22
            color: LVColor.White0
            font: LVFont.H5Headline16
        }

        Text {
            text: i18n.tr("draft_devices_clip_done")
            width: implicitWidth
            height: 22
            color: LVColor.White0
            font: LVFont.H5Headline16
        }
    }
    Text {
        anchors {
            top: titleLayout.bottom
            topMargin: 8
            left: parent.left
            leftMargin: 24
        }

        width: implicitWidth
        height: 16
        color: LVColor.Grey4
        font: LVFont.ButtonRegular11
        text: i18n.tr("mobile_can_transfer_drafts_at_will")
    }

    Rectangle {
       anchors {
           left: parent.left
           leftMargin: 24
           bottom: parent.bottom
           bottomMargin: 20
           right: parent.right
           rightMargin: 24
       }
       height: 28
       radius: 4
       gradient: Gradient {
           GradientStop { position: 0.0; color: "#EBB995" }
           GradientStop { position: 1.0; color: "#F5D4B7" }
       }
       Text {
           text: i18n.tr("subscribe_the_collaborative_version")
           color:LVColor.Black0
           font: LVFont.H6Headline14
           anchors.centerIn: parent
       }
       MouseArea {
           anchors.fill: parent
           onClicked: {
                root.self_close = false
                root.close()
                HomePageViewModel.sendDraftTranferVipGuideEvent("membership_type_buy")
                HomePageViewModel.openVipCenterPage("file_transfer_popup")
           }
       }
    }
}
