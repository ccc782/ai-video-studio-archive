Himport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Dockwidgets



MouseArea {
    id: root
    required property int resizeMargin
    required property bool resizeAllowed
    required property QtObject frameCpp
    required property int cursorPosition

    hoverEnabled: true

    cursorShape: {
        if (!enabled) {
            // Even if disabled the MouseArea changes cursor, as it's different than Item.enabled, so explicitly change cursor if disabled
            return Qt.ArrowCursor;
        }

        if ((cursorPosition === DockWidgets.CursorPosition_TopLeft || cursorPosition === DockWidgets.CursorPosition_BottomRight)) {
            return Qt.SizeFDiagCursor;
        } else if ((cursorPosition === DockWidgets.CursorPosition_TopRight || cursorPosition === DockWidgets.CursorPosition_BottomLeft)) {
            return Qt.SizeBDiagCursor;
        } else if (cursorPosition & DockWidgets.CursorPosition_Horizontal) {
            return Qt.SizeHorCursor;
        } else if (cursorPosition & DockWidgets.CursorPosition_Vertical) {
            return Qt.SizeVerCursor;
        } else {
            return Qt.ArrowCursor;
        }
    }

    enabled: resizeAllowed

    onFrameCppChanged: {
        if (frameCpp) {
            frameCpp.redirectMouseEvents(this)
        }
    }
}
