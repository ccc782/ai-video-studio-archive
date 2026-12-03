7import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import Cover
import MaterialPanel
import FunctionPanel
import Player
import Purchase

import VECreator
import GeneralBizUI

import Algorithom
import account_service
VEFlickable {
    id: editFlickable
    clip: true
    width: root.width
    height: 72
    verticalScrollbar.anchors.left: editFlickable.left
    verticalScrollbar.anchors.leftMargin: {
        return LVUtils.isRightToLeft(textArea.text) ? 1 : editFlickable.width - 2 - verticalScrollbar.width
    }

    property TextMaskSettingViewModel viewModel

    TextArea.flickable: TextArea {
        id: textArea
        color: LVColor.White0
        selectedTextColor: LVColor.Black00
        selectionColor: LVColor.Alpha60W
        selectByMouse: true
        font: LVFont.SubtitleRegular11
        wrapMode: TextArea.WrapAnywhere
        width: parent.width
        persistentSelection: true
        clip: true
        text: viewModel.context
        anchors {
            left: parent.left
            top: parent.top
        }
        
        readonly property int maxLength: viewModel.inputMaxLength()

        cursorDelegate: Component {
            id: cursordelegate
            Rectangle {
                width: 1
                color: "white"
                visible: textArea.activeFocus
                SequentialAnimation on visible {
                    running: textArea.activeFocus
                    loops: Animation.Infinite
                    NumberAnimation { to: 0; duration: 500 }
                    NumberAnimation { to: 1; duration: 500 }
                }
            }
        }

        background: Rectangle {
            radius: 4
            color: LVColor.Black0_BG_Level2
            anchors.fill: parent
        }

        MouseArea {
            id: textAreaMouseArea
            anchors.fill: parent
            hoverEnabled: true
            acceptedButtons: Qt.RightButton
            cursorShape: Qt.IBeamCursor
            onClicked: (mouse) => {
                if (mouse.button === Qt.RightButton) {
                    rightMenu.editControl = textArea
                    rightMenu.popup()
                }
            }
        }

        onTextChanged : {
            if(textArea.length > textArea.maxLength) {
                textArea.remove(textArea.maxLength, textArea.length);
            }
            viewModel.acceptContext(textArea.text, true)
        }

        onActiveFocusChanged: {
            if (activeFocus) {
                textArea.Overlay.overlay.onPressed.connect(checkMouseClick)
                textArea.Overlay.overlay.visible = true
            } else {
                textArea.Overlay.overlay.onPressed.disconnect(checkMouseClick)
            }
        }

        function checkMouseClick() {
            if(!textAreaMouseArea.containsMouse){
                textArea.focus = false
            }
        }

        VEEditMenu {
            id: rightMenu
            onVisibleChanged: {
                if (!visible) {
                    textArea.forceActiveFocus(Qt.MouseFocusReason)
                    textArea.focus = true
                }
            }
        }
    }
}
