1import QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import GeneralBiz
import GeneralBizUI

import Purchase
import VECreator

import FusionUI
import FunctionPanel
import DigitalHuman
OnlineResourceInfoView {
    id:root

    width: 86
    height: 114
    resInfoColor: LVColor.Fill_Background_Level5
    isElideRight: true
    itemLeftTopRadius: 8
    itemLeftBottomRadius: 8
    itemRightTopRadius: 8
    itemRightBottomRadius: 8
    titleLeftMargin: 0
    favbtnVisible: false
    

    
    // 多选框
    Item {
        id: selected_box
        property bool multiSelected: baseViewModel.selectedIndex >= 0
        visible: root.hovered || multiSelected
        width: 32
        height: 32
        anchors.top: parent.top
        anchors.right: parent.right

        Rectangle {
            id: selected_rect
            width: 16
            height: 16
            anchors.top: parent.top
            anchors.topMargin: 6
            anchors.right: parent.right
            anchors.rightMargin: 6
            radius: width / 2
            color: selected_box.multiSelected ? LVColor.Brand_Primary_Hover : Qt.rgba(0, 0, 0, 0.2)
            border.width: selected_box.multiSelected ? 0 : 1
            border.color: selected_box.multiSelected ? LVColor.Clear : LVColor.Text_Primary

            Text{
                text: baseViewModel.selectedIndex
                visible: selected_box.multiSelected
                anchors.centerIn: parent
                color: LVColor.White00
                font: LVFont.SubtitleSemibold11
            }
        }
        MouseArea {
            id: hoverArea
            anchors.fill: parent
            hoverEnabled: false

            onClicked: {
                baseViewModel.sigClickMultiSelected()
            }
        }
    }
    
    LinearGradient {
        anchors.bottom: parent.bottom
        anchors.left: parent.left
        width: parent.width
        height: 20
        start: Qt.point(0, 0)
        end: Qt.point(0, height)
        gradient: Gradient {
            GradientStop {
                position: 0.0
                color: LVColor.Clear
            }
            GradientStop {
                position: 0.2
                color: LVColor.Alpha06B
            }
            GradientStop {
                position: 1.0
                color: LVColor.Alpha40B
            }
        }
    }
    // 时长
    Text {
        id: durationLabel
        text: baseViewModel ? baseViewModel.durationString : ""
        color: LVColor.White00
        font: LVFont.OverlineRegular10
        
        anchors {
           left: parent.left
           leftMargin: 4
           bottom: parent.bottom
           bottomMargin: 4
        }

        layer.enabled: true
        layer.effect: DropShadow {
            transparentBorder: true
            horizontalOffset: 0
            verticalOffset: 0
            color: LVColor.Alpha50B_Black_05
        }
        horizontalAlignment: Text.AlignHCenter
        

    }
}
