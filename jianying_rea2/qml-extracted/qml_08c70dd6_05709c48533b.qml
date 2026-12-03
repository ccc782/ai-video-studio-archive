import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import FusionUI
PanelSettingCommonViewContentItem {
    id: root
    
    Image {
        id: multiImg
        smooth: true
        asynchronous: true
        width: 140
        height: 81
        sourceSize: Qt.size(width * 2, height * 2)
        source: "qrc:/FunctionPanel/resources/multiSelected.svg"
        anchors.centerIn: parent
    }
    
    Label {
        id: multiLabel
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.top: multiImg.bottom
        anchors.topMargin: 16
        text: i18n.tr("pc_the_selected_effects_have_different_parameters_batch_operations")
        color: LVColor.Text_Primary
        font: LVFont.H6Headline14
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Label.Wrap
    }
    
    Label {
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.top: multiLabel.bottom
        anchors.topMargin: 8
        text: i18n.tr("the_parameter_adjustment_operation_cannot");
        color: LVColor.Text_Tertiary
        font: LVFont.ButtonRegular11
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.Wrap
    }
}

