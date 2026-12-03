Yimport QtQuick
import FusionUI
import MaterialPanel
import FunctionPanel

import VECreator
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBizUI

QUITabControl {
    id: root
    height: 48

    radius: 4
    orientation: ListView.Horizontal

    defaultTextColor: LVColor.Text_Primary
    pressedTextColor: defaultTextColor
    selectedTextColor: LVColor.Brand_Primary_Default

    defaultFont: LVFont.SubtitleSemibold12
    selectedFont: LVFont.SubtitleSemibold12

    spacing: 0
    hasSwitchButton: false
    
    signal tabClicked(var category_key)
    
    delegate: Item {
        id: wrapper
        width: contentWrapperReact.width
        height: root.height

        Rectangle {
            id: contentWrapperReact
            anchors.centerIn: parent
            width: 68
            height: root.height
            color: LVColor.Clear

            Text {
                id: titleLabel
                anchors {
                    horizontalCenter: parent.horizontalCenter
                    verticalCenter: parent.verticalCenter
                }
                text: model.categoryName
                color: wrapper.ListView.isCurrentItem ? selectedTextColor : defaultTextColor
                font: wrapper.ListView.isCurrentItem ? selectedFont : defaultFont
                verticalAlignment: Qt.AlignVCenter
            }

            Rectangle {
                width: titleLabel.width / 2.0
                height: 2
                radius: 2
                color: LVColor.Brand_Primary_Default
                visible: wrapper.ListView.isCurrentItem
                anchors {
                    horizontalCenter: parent.horizontalCenter
                    bottom: parent.bottom
                    bottomMargin: 0
                }
            }
        }

        MouseArea {
            anchors.fill: parent
            onClicked: {
                root.prevIndex = root.currentIndex
                root.currentIndex = model.index
                root.tabClicked(model.categoryKey)
            }
        }
    }
}
