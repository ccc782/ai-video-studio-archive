Bimport QtQuick
import GeneralBiz

import QtQml.Models
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import FusionUI
import MaterialPanel
import FunctionPanel
import Player
import Purchase

import VECreator
import GeneralBizUI
import Algorithom
LVPopupWindow {
    id: root
    visible: false
    shadowColor: LVColor.Clear
    borderWidth: 0
    shadowRadius: 0
    shadowVerticalOffset: 0
    property int contentWidth: 176
    property int contentHeight: 110
    property ToneStyleAdjustGuideBubbleViewModel baseViewModel: ToneStyleAdjustGuideBubbleViewModel {}

    Connections {
        target: root.baseViewModel
        function onWheelChanged() {
            root.visible = false
        }
    }
    
    onVisibleChanged: {
        if (root.baseViewModel) {
            root.baseViewModel.needInstallEventFilter(visible)
        }
    }

    content: Item {
        width: root.contentWidth
        height: root.contentHeight

        Image {
            id: guideBubbleBG
            anchors.fill: parent
            antialiasing: true
            smooth: true
            source: "qrc:/FunctionPanel/resources/Text/textread/tone_adjust_style_guildeline.svg"
            sourceSize: Qt.size(parent.width * 2, parent.width * 2)
        }
        // 标题
        Text {
            id: guideBubbleTittle
            anchors {
                left: parent.left
                leftMargin: 8
                right: parent.right
                rightMargin: 8
                top: parent.top
                topMargin: 8
            }
            maximumLineCount: 1

            text: i18n.tr(LVSystemInfo.isMobile ? "pc_voice_guide_emotion_pad" : "pc_voice_guide_emotion")
            color: LVColor.Black00
            font: LVFont.ButtonRegular11
            horizontalAlignment:  Text.AlignLeft
            elide: Text.ElideRight

            LVToolTip {
                anchors.fill: parent
                visible: guideBubbleTittle.truncated && guideBubbleTittle.visible
                text: guideBubbleTittle.text
            }
        }

        // [知道了]
        Text {
            id: guideBubbleKnewIt
            anchors {
                left: parent.left
                leftMargin: 8
                right: parent.right
                rightMargin: 8
                bottom: parent.bottom
                bottomMargin: 14
            }
            maximumLineCount: 1

            text: i18n.tr("pc_i_know")
            color: LVColor.Black00
            font: LVFont.ButtonSemibold11
            horizontalAlignment:  Text.AlignRight
            elide: Text.ElideRight

            LVToolTip {
                anchors.fill: parent
                visible: guideBubbleKnewIt.truncated && guideBubbleKnewIt.visible
                text: guideBubbleKnewIt.text
            }
        }
        MouseArea {
            anchors.fill: parent
            hoverEnabled: false

            onPressed: {
                root.visible = false
            }
        }
    }
}