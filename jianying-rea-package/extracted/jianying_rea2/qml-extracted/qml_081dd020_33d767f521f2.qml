import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import FusionUI
import VECreator
import MaterialPanel
import GeneralBiz

QUIButton{
    id: root
    textDefaultColor: "#000000"
    hoveredMaskColor: Qt.rgba(0, 0, 0, 0.2)
    activedMaskColor:  Qt.rgba(0, 0, 0, 0.6)
    title: i18n.tr("pc_fashionmodel_action_generate")
    color: "#FFFFFF"
    radius: 8
    gapOfLabelNIcon: 2
    defaultIconSource: "qrc:/AIModel/resources/ai_icon.png"
    titleFont: LVFont.SubtitleMedium16
    mouseCursorShape: Qt.PointingHandCursor
    imageSourceSize: Qt.size(97, 96)
    imageVerticalCenterOffset: 1
    iconWidth: 30
    iconHeight: 30
    activeMaskUpperThanTextAndIcon: true
}