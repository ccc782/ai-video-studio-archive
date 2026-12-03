^import QtQuick
import QtQuick.Layouts

import VECreator
import GeneralBiz
import FusionUI
DebugRowContainer {
    id: root

    property var secondColumnText: ""

    visible: !!secondColumnText

    TextInput {
        Layout.fillWidth: true
        Layout.preferredHeight: contentHeight
        color: LVColor.White0
        font: LVFont.ButtonSemibold11
        horizontalAlignment: Text.AlignLeft
        readOnly: true
        selectByMouse: true
        text: root.secondColumnText ?? ""
        verticalAlignment: Text.AlignVCenter
        wrapMode: TextInput.Wrap
    }
}
