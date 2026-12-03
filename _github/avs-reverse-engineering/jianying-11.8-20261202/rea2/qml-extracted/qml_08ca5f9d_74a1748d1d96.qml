import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    ColumnLayout {
        anchors.fill: parent
        spacing: 8

        Label {
            text: "input tool_calls json"
            color: "#bbbbbb"
            wrapMode: Text.WordWrap
            Layout.fillWidth: true
        }

        ScrollView {
            Layout.fillWidth: true
            Layout.preferredHeight: 120

            TextArea {
                id: input
                width: parent.width
                placeholderText: "input tool_calls json"
                selectByMouse: true
                wrapMode: TextEdit.WrapAnywhere
                color: "white"
                background: Rectangle {
                    color: "#2b2d30"
                    border.color: input.activeFocus ? "#3574f0" : "#4b4d50"
                    radius: 4
                }
            }
        }

        Button {
            text: "Parse & Run"
            Layout.alignment: Qt.AlignLeft
            onClicked: controller.runCommand(input.text)   // C++ 控制器
        }

        ScrollView {
            Layout.fillWidth: true
            Layout.fillHeight: true

            TextArea {
                id: status
                width: parent.width // 确保宽度跟随 ScrollView
                color: "steelblue"
                wrapMode: TextEdit.WrapAnywhere
                readOnly: true
                selectByMouse: true
                background: Item {}
            }
        }
    }

    Connections {
        target: controller
        function onRunOk(message)  { status.color = "seagreen"; status.text = message }
        function onRunError(code, message) { status.color = "crimson"; status.text = "Error " + code + ": " + message }
    }
}
