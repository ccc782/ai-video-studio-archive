import QtQuick
import FusionUI
import MaterialPanel

import VECreator
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBizUI


LVButton {
    property int iconImageSize: 20
    property color hoveredBgColor: LVColor.White1A
    width: 24
    height: 24
    iconButtonSpace: 0
    iconImg.height: iconImageSize
    iconImg.width: iconImageSize
    //radius: 4
    hoveredBackgroundColor: hoveredBgColor 
    normalBackgroundColor:  LVColor.Clear
    pressedBackgroundColor: LVColor.Transparency_Black_010

    property alias  toolTipText:toolTips.text
    outsideTipContainsMouse: toolTipText.length > 0  ? toolTips.hovered : false

    LVToolTip {
        id: toolTips
        anchors.fill: parent
        visible: text.length > 0 
    }
}