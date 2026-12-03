 
import QtQuick
import QtQuick.Layouts
import FusionUI

// 搜索按钮
QUIButton {
    id: root
    property string colorModeSvgProvider: "image://modecolor/"
    visible: true

    width: 24
    height: 24
    radius: 4
    defaultColor: hovered ? LVColor.White1A : LVColor.Clear
    hoveredMaskColor: LVColor.Clear
    checkedMaskColor: LVColor.Fill_TransParency_Block
    defaultIconSource: colorModeSvgProvider + "qrc:/HomeScene/resources/search_icon.svg"
    activedIconSource: colorModeSvgProvider + "qrc:/HomeScene/resources/search_icon.svg"
    iconSourceSize: Qt.size(24, 24)
    imageAsynchronous: true
    Layout.preferredHeight: 24
    Layout.preferredWidth: 24
    Behavior on scale {
        PropertyAnimation {
            duration: 300
        }
    }
}
