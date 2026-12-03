d
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import FusionUI
import MaterialPanel
import GeneralBizUI

LVModalDialog {
    id: root

    property real progress_value : 0
    property var viewModel
    modality: Qt.ApplicationModal
    movable: false
    closeOnCtrlW: false
    closeOnEsc: false
    enableFixMacBackgroundColor: LVSystemInfo.isMac || LVSystemInfo.isWin11
    fixedHeight: 232
    fixedWidth: 192

    Rectangle{
        anchors.fill: parent
        color: "#25262b"

        Rectangle {
            id: aiImage
            color: LVColor.Transparency_White_100
            anchors.top: parent.top
            anchors.horizontalCenter: parent.horizontalCenter
            height: 108
            width: 192
            GuidePlayer {
                id: guidePlayer
                anchors.fill: parent
                source: CAPCUT ? "/Guide/Video/ai_roughcut_progress.mp4" : "/Guide/Video/ai_roughcut_progress.mp4"
                Component.onCompleted: {
                    guidePlayer.Play()
                }
            }
        }

        Text {
            id: generText
            text: i18n.tr("pc_clipper_progress_title").arg(Math.ceil(progress_value))
            anchors.top: aiImage.bottom
            anchors.topMargin: 6
            horizontalAlignment: Text.AlignHCenter
            width: parent.width
            font: LVFont.H6Headline14
            color: LVColor.White0_Text_Primary
        }

        Item {
            id:progressTipItem
            anchors.top: generText.bottom
            anchors.topMargin: 8
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.leftMargin: 10
            anchors.rightMargin: 10
            width: 160
            height: 36

            Text {
                id: progressTipText
                text: i18n.tr("pc_clipper_progress_info")
                horizontalAlignment: Text.AlignHCenter
                wrapMode:Text.Wrap
                width : parent.width
                font: LVFont.OverlineRegular10
                color: LVColor.Grey2
                elide: Text.ElideRight
            }
        }

        LVButton {
            textFont:LVFont.ButtonSemibold11
            text: i18n.tr("pc_clipper_progress_cancel_btn")
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.top:progressTipItem.bottom
            anchors.topMargin: 8
            width: 160
            height:28
            shapeRaduis:4
            normalBackgroundColor:LVColor.Black5
            pressedBackgroundColor:LVColor.Black2
            onClicked:{
                if(root.viewModel){
                   root.viewModel.cancelAIRoughCut(true);
                }
            }
        }
    }

    Component.onCompleted: {

    }
}
