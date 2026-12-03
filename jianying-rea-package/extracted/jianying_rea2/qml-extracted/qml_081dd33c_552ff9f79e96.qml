%/**************************************************************************
 *   @fileName      VECapsuleButtons.qml
 *   @projectName   VideoFusion
 *   @date          2023-04-12
 *   @author        全泽宇
 *   @brief         胶囊按钮
 *   @design See Figma: https://www.figma.com/file/cBy1PrP2RwFK6wEVJ8DRGz/%E5%B7%A5%E5%85%B7%E7%AB%AF%E6%90%9C%E7%B4%A2%E4%BC%98%E5%8C%96%E4%BA%8C%E6%9C%9F?node-id=1435%3A93292&mode=dev
 *   @copyright     Copyright © 2023 Bytedance All rights reserved.
 **************************************************************************/
import QtQuick 2.0

import FusionUI
Rectangle {
    id: selectItems
    color: LVColor.Clear
    height: implicitedHeight
    opacity: enabled ? 1 : 0.2
    property var model: []
    property int selectedIndex: 0
    property int implicitedHeight: flow.implicitHeight
    property color fontColorActive:  LVColor.White0_Text_Primary
    property color fontColorNormal: LVColor.Grey5_Text_Tertiary
    property color backgroundColorActive: LVColor.Fill_Button_Level3
    property color backgroundColorNormal: LVColor.Fill_Button_Level2
    property color backgroundColorHover: LVColor.Fill_Button_Level3

    signal click()

    Flow {
        id: flow
        anchors.fill: parent
        spacing: 9
        Repeater {
            id: rept
            model: selectItems.model
            SelectItem {
                title: modelData // 全部、可商用
                index: model.index
            }
        }
    }

    // 单个胶囊按钮
    component SelectItem: Item {
        id: selectItem
        width: itemBackground.width
        height: itemBackground.height
        visible: title.length != 0 || index == -1
        property string title: ""
        property int index: -1
        property bool selected: index == selectItems.selectedIndex
        Rectangle {
            id: itemBackground
            width: text.contentWidth + 16
            height: 18
            color: selected ? LVColor.Brand_Primary_Default : selectItems.backgroundColorNormal
            radius: 12
        }
        // 因为点击时设置了itemBackground的透明度，导致边框颜色也有透明度了，用一个新的rect设置边框
        Rectangle {
            id: borderRect
            anchors.fill: itemBackground
            radius: itemBackground.radius
            color: LVColor.Clear
            border.color: LVColor.Clear
            border.width: 0.6
        }
        Text {
            id: text
            anchors.horizontalCenter: itemBackground.horizontalCenter
            anchors.verticalCenter: itemBackground.verticalCenter
            text: selectItem.title
            font: LVFont.OverlineRegular10
            color: selectItems.fontColorNormal
        }
        MouseArea {
            id: mouseArea
            anchors.fill: parent
            cursorShape: Qt.PointingHandCursor
            hoverEnabled: selectItems.enabled
            onEntered: {
                if (!selectItem.selected) {
                    text.color = selectItems.fontColorActive
                    itemBackground.color = selectItems.backgroundColorHover
                }
            }

            onExited: {
                if (!selectItem.selected) {
                    text.color = selectItems.fontColorNormal
                    itemBackground.color = selectItems.backgroundColorNormal
                }
            }

            onPressed: {
                if (selectItems.selectedIndex !== selectItem.index)
                {
                    selectItems.selectedIndex = selectItem.index
                    selectItems.click()
                }
            }
        }
        onSelectedChanged: {
            itemBackground.color = selected ? selectItems.backgroundColorActive : selectItems.backgroundColorNormal
            borderRect.border.color = selected ? LVColor.Brand_Primary_Line : "transparent"
            text.color = selected ? selectItems.fontColorActive : selectItems.fontColorNormal
        }
    }
}
