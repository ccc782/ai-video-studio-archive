1import QtQuick
import Dockwidgets



Rectangle {
    id: root
    property int indicatorType: DockWidgets.DropLocation_None
    readonly property bool isHovered: _window.indicators.currentDropLocation === indicatorType
    color: "transparent"
    radius: 1
    width: 256
    height: 256
}
