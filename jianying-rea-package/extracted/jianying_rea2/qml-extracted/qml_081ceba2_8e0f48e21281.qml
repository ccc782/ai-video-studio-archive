Limport QtQuick
import Dockwidgets
import GeneralBizUI


Item {
    id: root
    anchors.fill: parent
    readonly property int outterMargin: 10
    readonly property int innerMargin: 10
    visible: width > 50 && height > 50 // don't show if window is too small'

    Indicator {
        visible: true
        indicatorType: DockWidgets.DropLocation_OutterLeft
        x: _window.indicators.dropItemRect.x
        y: _window.indicators.dropItemRect.y
        width: _window.indicators.dropItemRect.width
        height: _window.indicators.dropItemRect.height
    }
}
