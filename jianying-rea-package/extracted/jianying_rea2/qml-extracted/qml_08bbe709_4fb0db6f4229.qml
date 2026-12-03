Eimport QtQml.Models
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

    Item {
        width: 168
        height: 114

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
            text: FeedFlowUtils.templateReplaceString(i18n.tr("no_text_audio_changed_in_current_cut"))
            color: LVColor.Grey3
            font: LVFont.SubtitleRegular12
            horizontalAlignment: Text.AlignHCenter
        }
    }
}
