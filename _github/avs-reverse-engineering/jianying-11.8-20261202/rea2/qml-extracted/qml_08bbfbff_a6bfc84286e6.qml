
#import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FeedFlow
import FusionUI
import FunctionPanel

import VECreator
PanelSettingCommonViewContentItem {
    id: root
    
    property var viewModel: DraftInspectorVideoTemplateDefaultViewModel{}

    Item {
        id: textEditUnsupportedView
        
        width: 168
        height: 114
        
        visible: viewModel.isSupported && !viewModel.isTextEditSupported

        anchors {
            centerIn: parent
        }

        LVSVGImage {
            anchors {
                top: parent.top
                horizontalCenter: parent.horizontalCenter
            }
            source: "qrc:/FunctionPanel/resources/draftTemplateDefaultViewText.svg"
            width: 140
            height: 80
        }

        Text {
            anchors {
                left: parent.left
                right: parent.right
                bottom: parent.bottom
            }
            height: 18
            text: FeedFlowUtils.templateReplaceString(i18n.tr("pc_template_no_text_change"))
            color: LVColor.Grey3
            font: LVFont.SubtitleRegular12
            horizontalAlignment: Text.AlignHCenter
        }
    }
    
    Item {
        anchors.fill: parent
        
        visible: !textEditUnsupportedView.visible
        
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
            text: i18n.tr("multiple_types_fragments_selected")
            color:  LVColor.Text_Primary
            font: LVFont.H6Headline14
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Label.Wrap
        }
        
        Label {
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.top: multiLabel.bottom
            anchors.topMargin: 8
            text: i18n.tr("the_parameter_adjustment_operation_cannot");
            color: LVColor.Grey1
            font: LVFont.ButtonRegular11
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
        }
    }
}
