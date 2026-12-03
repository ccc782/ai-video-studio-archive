2import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Dialog {
    id: root

    property real hostWidth: 760
    property real hostHeight: 500

    title: "Export Cache/History"
    modal: true
    width: Math.min(hostWidth * 0.9, 760)
    height: Math.min(hostHeight * 0.9, 500)
    standardButtons: Dialog.Close

    function openWithText(value) {
        exportTextArea.text = value
        open()
    }

    contentItem: ColumnLayout {
        spacing: 8

        ScrollView {
            Layout.fillWidth: true
            Layout.fillHeight: true
            clip: true

            TextArea {
                id: exportTextArea
                width: parent.width
                readOnly: true
                selectByMouse: true
                wrapMode: TextEdit.WrapAnywhere
                color: "#d6d6d6"
                background: Rectangle {
                    color: "#2b2d30"
                    border.color: "#4b4d50"
                    radius: 4
                }
            }
        }
    }
}
