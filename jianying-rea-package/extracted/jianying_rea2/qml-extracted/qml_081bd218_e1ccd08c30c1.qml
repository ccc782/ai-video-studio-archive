import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FeedFlow
import FusionUI
import MaterialPanel

import VECreator
import GeneralBizUI
import account_service
ColumnLayout {
    id: root

    property real maxCountShowWord: 9
    property var defaultNoDataIconPath : "qrc:/MaterialPanel/resource/Base/searchnodata_text.svg"
    property var defaultNoDataIconWidth : 156
    property var defaultNoDataIconHeight : 82
    property alias textTipText: textTip.text
    property alias textTipFont: textTip.font
    property alias textTipColor: textTip.color
    property var textTipTopMargin: 30
    property alias smallTipTextVisible: smallTipText.visible
    property alias smallTipTextText: smallTipText.text
    property alias buttonVisible: button.visible
    property alias buttonText: button.text

    anchors.verticalCenter: parent.verticalCenter
    anchors.horizontalCenter: parent.horizontalCenter

    spacing: 0
    width: 180

    signal buttonClicked()

    Image {
        id: noDataIcon
        source: root.defaultNoDataIconPath
        width: root.defaultNoDataIconWidth
        height: root.defaultNoDataIconHeight
        sourceSize: Qt.size(width,height)
        Layout.alignment: Qt.AlignHCenter
        fillMode: Image.Pad
    }
    Item {
        visible: textTip.visible
        Layout.fillWidth: true
        Layout.preferredHeight: root.textTipTopMargin
    }
    Text {
        id: textTip
        text: i18n.tr("no_more_results")
        font: LVFont.OverlineRegular10
        color: LVColor.Grey1
        Layout.alignment: Qt.AlignHCenter
        horizontalAlignment: Text.AlignHCenter
    }
    Item {
        visible: smallTipText.visible
        Layout.fillWidth: true
        Layout.preferredHeight: 8
    }
    Text {
        id: smallTipText
        text: i18n.tr("pc_0_related") + i18n.tr("pc_result")
        color: LVColor.Grey1
        font: LVFont.SubtitleRegular12
        horizontalAlignment: Text.AlignHCenter
        Layout.alignment: Qt.AlignHCenter
        width: parent.width
    }
    Item {
        visible: button.visible
        Layout.fillWidth: true
        Layout.preferredHeight: 16
    }
    LVButton {
        id: button
        visible: false
        text: "button"
        Layout.alignment: Qt.AlignHCenter
        Layout.preferredHeight: 28
        Layout.preferredWidth: 100

        onClicked: {
            root.buttonClicked()
        }
    }

    function searchWordConvert(searchWord){
        if(searchWord.length > root.maxCountShowWord){
            var strInfo = searchWord.substr(0, root.maxCountShowWord)
            return strInfo + "..."
        }
        return searchWord
    }
}
