
uimport QtQuick
import QtQuick.Layouts
import FusionUI

LVModalDialog {
    id: root
    property var viewModel: null

    deleteOnClose: false
    closeOnEsc: false

    fixedHeight: Math.max(subTitleText.height + titleText.height + 106, 112)
    fixedWidth: 353

    onClosing: {
        viewModel?.close()
    }

    Item {
        id: contentItem
        anchors.fill: parent

        Text {
            id: titleText
            color: LVColor.White0
            font: LVFont.H5Headline16
            maximumLineCount: 4
            text: i18n.tr("authentication_prompt_pc")
            height: visible ? implicitHeight : 0
            wrapMode: Text.Wrap

            anchors {
                left: parent.left
                margins: 16
                right: parent.right
                top: parent.top
            }
        }
        Text {
            id: subTitleText
            color: LVColor.Grey2
            font: LVFont.ButtonRegular11
            maximumLineCount: 4
            text: i18n.tr("corporate_identity_information_enterprise_version")
            width: 320
            wrapMode: Text.Wrap

            anchors {
                horizontalCenter: parent.horizontalCenter
                top: titleText.bottom
                topMargin: 8
            }

            onTextChanged: {
                if (subTitleText.height != 0) {
                    root.fixedHeight = Math.max(titleText.height + subTitleText.height + 106, modalDialog.fixedHeight)
                }
            }
        }

        RowLayout {
            id: buttonLayout
            layoutDirection: LVSystemInfo.isWin ? Qt.LeftToRight : Qt.RightToLeft
            spacing: 8
            anchors {
                right: parent.right
                rightMargin: 16
                bottom: parent.bottom
                bottomMargin: 16
            }

            LVButton {
                id: confirmBtn
                primary: true
                text: i18n.tr("go_to_authentication")
                width: 72

                onClicked: {
                    viewModel?.reauthorize()
                }
            }

            LVButton {
                id: cancelBtn
                text: i18n.tr("cancel")
                width: 72

                onClicked: {
                    viewModel?.cancelClicked()
                    root.close()
                }
            }
        }
    }
    Shortcut {
        enabled: root.confirmOnPressEnter
        sequences: ["enter", "return"]

        onActivated: {
            confirmBtn.clicked();
        }
    }
}
