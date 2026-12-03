Fimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import FusionUI

import GeneralBiz
import VECreator
import GeneralBizUI
import TextEditor
Item {
    id: root
    focus: false

    signal sigClosed()

    MouseArea {
        anchors.fill: parent
        preventStealing: true
        objectName: "popupLayerArea"

        onPressed: (mouse) => {
            let clickedItem = root.childAt(mouseX, mouseY)
            if (clickedItem && clickedItem.objectName !== "popupLayerArea") {
                return
            }

            root.visible = false
            mouse.accepted = false

            sigClosed()
        }
    }

    function popup() {
        root.visible = true
    }

    function close() {
        root.visible = false
    }
}
