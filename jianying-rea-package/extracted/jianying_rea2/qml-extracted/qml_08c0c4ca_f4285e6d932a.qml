$import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import FusionUI
PanelSettingCommonViewContentItem {
    id: root
    
    property var viewModel: DraftInspectorMultipleSelectionDefaultViewModel{}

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
        text: {
            if (viewModel.isGroupSelection) {
                return i18n.tr("pc_multiple_classes_of_clips_in_composition")
            }
            
            return i18n.tr("multiple_types_fragments_selected")
        }
        color: LVColor.Text_Primary
        font: LVFont.H6Headline14
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Label.Wrap
    }

    Label {
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.top: multiLabel.bottom
        anchors.topMargin: 8
        text: {
            if (viewModel.isGroupSelection) {
                return i18n.tr(LVSystemInfo.isMobile ? "pc_double-click_the_combined_clip_to_adjust_the_parameters_pad" : "pc_double-click_the_combined_clip_to_adjust_the_parameters")
            }
            
            return i18n.tr("the_parameter_adjustment_operation_cannot");
        }
        color: LVColor.Text_Tertiary
        font: LVFont.ButtonRegular11
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.Wrap
    }
}
