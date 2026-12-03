import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
Rectangle {
    id: root
    width: 130
    height: 24
    color: LVColor.Black00
    radius: 4

    border.width: 1
    border.color: LVColor.Black4

    property string defaultText
    
    signal search(var text)
    signal refresh()

    function startSearch() {
        if (inputArea.text.length !== 0)
            root.search(inputArea.text)
        else
            root.refresh()
    }

    function reset() {
        inputArea.clear()
        inputArea.focus = false
    }

    LVSVGImage {
        id: searchIcon
        height: 18
        width: height
        source: "qrc:/GeneralBizUI/resources/search_edit/search_white.svg"
        anchors {
            left: root.left
            leftMargin: 3
            verticalCenter: root.verticalCenter
        }
    }

    TextField {
        id: inputArea
        padding: 0
        height: 16
        selectByMouse: true
        placeholderText: defaultText
        placeholderTextColor: LVColor.Grey0
        font: LVFont.ButtonRegular11
        color: LVColor.Text_Primary
        background: Rectangle {
            color: LVColor.Black00
        }

        anchors {
            left: searchIcon.right
            leftMargin: 2
            right: closeBtn.left
            rightMargin: 2
            verticalCenter: root.verticalCenter
        }

        cursorVisible: inputArea.activeFocus
        cursorDelegate: Component {
            id: cursordelegate
            Rectangle {
                id: cursordelegaterect
                width: 1
                color: LVColor.Brand_Primary_Default
                visible: inputArea.activeFocus
                SequentialAnimation on visible {
                    running: inputArea.activeFocus
                    loops: Animation.Infinite
                    NumberAnimation { to: 0; duration: 500 }
                    NumberAnimation { to: 1; duration: 500 }
                }
            }
        }

        onAccepted: {
            startSearch()
            inputArea.focus = false
        }
    }


    QUIButton {
        id: closeBtn
        visible: inputArea.length > 0
        width: 18
        height: width
        defaultColor: LVColor.Black4
        radius: 9
        anchors {
            right: root.right
            rightMargin: 3
            verticalCenter: root.verticalCenter
        }

        defaultIconSource: "qrc:/HomeScene/resources/close_icon.svg"
        iconWidth: 18
        iconHeight: 18

        onClicked: {
            root.refresh()
            inputArea.clear()
            inputArea.focus = false
        }
    }
}
