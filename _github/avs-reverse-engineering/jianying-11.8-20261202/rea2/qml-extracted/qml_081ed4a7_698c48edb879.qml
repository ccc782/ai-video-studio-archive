wimport QtQuick
import FusionUI

import VECreator
QUITabControl {
    id: root

    width: 96
    radius: 4
    orientation: ListView.Vertical

    bgColor: LVColor.Black4
    defaultColor: LVColor.Black5
    pressedColor: LVColor.Black5
    selectedColor: LVColor.Black5

    defaultTextColor: LVColor.Text_Primary
    pressedTextColor: LVColor.Brand_Primary_Default
    selectedTextColor: LVColor.Brand_Primary_Default

    defaultFont: LVFont.SubtitleRegular12
    selectedFont:LVFont.SubtitleRegular12

    topMargin: 15
    bottomMargin: 15
    leftMargin: 12
    rightMargin: 12
    spacing: 12

    delegate: Rectangle {
        id: wrapper
        width: 72
        height: 28

        radius: root.radius
        color: wrapper.ListView.isCurrentItem ? root.selectedColor :
                                                (wrapperMouse.containsPress ? root.pressedColor :
                                                                              root.defaultColor)
        Image {
            id: flag
            source: "qrc:/GeneralBizUI/resources/controls/tab_control/btnArrowRightExpand.svg"
            sourceSize.width: 6
            sourceSize.height: 6
            x: 5
            y: 12
        }

        Text {
            id: titleLabel
            text: modelData
            anchors {
                top: parent.top
                topMargin: 6
                left: flag.right
                leftMargin: 5
            }

            font: wrapper.ListView.isCurrentItem ? selectedFont : defaultFont
            color: wrapper.ListView.isCurrentItem ? root.selectedTextColor :
                                                    (wrapperMouse.containsPress ? root.pressedTextColor :
                                                                                  root.defaultTextColor)
        }

        MouseArea {
            id: wrapperMouse
            anchors.fill: parent
            enabled: root.enabled
            onClicked: {
                root.currentIndex = index
                root.clicked(root.currentIndex)
            }
        }
    }
}

