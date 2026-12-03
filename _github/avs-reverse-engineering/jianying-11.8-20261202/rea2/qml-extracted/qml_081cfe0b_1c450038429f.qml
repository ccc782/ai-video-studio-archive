Jimport QtQuick

import FusionUI
import FusionUI
import "." as DOCK
import FusionUI
Rectangle {
    id: root
    readonly property QtObject independentWindowCpp: parent
    readonly property QtObject titleBarCpp: independentWindowCpp ? independentWindowCpp.titleBar : null
    readonly property int titleBarHeight: titleBar.heightWhenVisible
    property int margins: 4

    anchors.fill: parent
    radius: 10
    color: LVColor.Black0

    onTitleBarHeightChanged: {
        if (independentWindowCpp)
            independentWindowCpp.geometryUpdated();
    }
    onIndependentWindowCppChanged: {
        if (independentWindowCpp) {
            independentWindowCpp.setFrameArea(frameArea)
        }
    }

    Loader {
        id: titleBar
        readonly property QtObject titleBarCpp: root.titleBarCpp
        readonly property int heightWhenVisible: item.heightWhenVisible
        source: "qrc:/GeneralBizUI/dock_widget/Views/DockWidgetTitleBar.qml"

        anchors {
            top:  parent ? parent.top : undefined
            left: parent ? parent.left : undefined
            right: parent ? parent.right : undefined
            margins: root.margins
        }
    }

    Item {
        id: frameArea
        anchors {
            left: parent ? parent.left : undefined
            right: parent ? parent.right : undefined
            top: titleBar.bottom
            bottom: parent ? parent.bottom : undefined

            leftMargin: root.margins
            rightMargin: root.margins
            bottomMargin: root.margins
        }
    }
}
