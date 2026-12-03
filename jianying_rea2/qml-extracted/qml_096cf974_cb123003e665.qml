4import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FusionUI
import TemplatePublish

LVMenuItem {
    id: teamMenuItem

    property TemplatePublishEntranceViewModel publishViewModel : null
    property bool inExport: false

    text: i18n.tr("pc_template_release")

    signal itemTriggered()

    onTriggered: {
        teamMenuItem.itemTriggered()
        publishViewModel?.onClickedSpaceTemplate();
    }
    contentItem: RowLayout {
        implicitHeight: teamMenuItem.menuItemHeight
        Text {
            id: itemText
            color: teamMenuItem.enabled ? LVColor.White0 : LVColor.Black5
            font: teamMenuItem.textFont
            horizontalAlignment: Text.AlignLeft
            text: teamMenuItem.text
            textFormat: Text.PlainText
            verticalAlignment: Text.AlignVCenter
            onContentWidthChanged: (contentWidth) => {
                teamMenuItem.contentWidth = Math.max(teamMenuItem.contentWidth, contentWidth)
            }
            MouseArea {
                id: textHoverArea
                anchors.fill: parent
                hoverEnabled: true
            }

            LVToolTip {
                anchors.fill: parent
                visible: imageHoverArea.hoverEnabled && inExport
                text: i18n.tr("pc_backend_export_homepage_toast_exporting")
            }
        }
        Image {
            Layout.alignment:  Qt.AlignVCenter
            Layout.preferredWidth: 10
            Layout.preferredHeight: 10
            antialiasing: true
            sourceSize.width: 10
            sourceSize.height: 10
            source: "qrc:/Export/resources/bussiness_check_tips.svg"
            MouseArea {
                id: imageHoverArea
                anchors.fill: parent
                hoverEnabled: true
            }
            LVToolTip {
                anchors.fill: parent
                visible: imageHoverArea.hoverEnabled
                text: i18n.tr("pc_draft_more_release_template_note")
            }
        }
    }
}
