)import QtQuick
import QtQuick.Window
import GeneralBiz
import MaterialPanel
import Player

import VECreator
import FusionUI
import GeneralBizUI
import QtQuick.Controls
import QtQuick.Layouts
Item {
    property MultiCameraPageGroupData itemValue: null
    clip: true
    Grid {
        columns: itemValue.nCol
        rows: itemValue.nRow
        rowSpacing: 1
        columnSpacing: 1
        anchors.fill: parent
        Repeater {
            model: itemValue.items
            Rectangle {
                id: rectColor
                width: (parent.width - 4) / itemValue.nCol
                height: (parent.height - 4) / itemValue.nRow

                color:  {
                    if (modelData.selected) {
                        return LVColor.Brand_Primary_Default
                    } else if (modelData.isVisible) {
                        return LVColor.Text_Primary
                    } else {
                        return LVColor.Clear
                    }
                }
                border.width:1
                border.color:{
                    if (!modelData.isVisible) {
                        return LVColor.Text_Primary
                    }
                    return rectColor.color
                }
            }
        }
    }
}
