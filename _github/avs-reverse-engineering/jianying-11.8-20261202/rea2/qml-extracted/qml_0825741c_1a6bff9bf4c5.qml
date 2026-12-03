iimport QtQuick
import QtQuick.Layouts
import FusionUI
import Player
import GeneralBiz
import QtQuick.Controls
import Qt5Compat.GraphicalEffects

import GeneralBizUI
LVPopupWindow {

    signal scaleChanged(var scale)

    property string curSelectItemId: internal.categoryIds[0]["type"]

    QtObject {
        id: internal
        property int itemHeight: 28
        property var categoryIds: [{
            "type": i18n.tr("pc_adapt"),
            "tag": 1
        }, {
            "type": "50%",
            "tag": 0.5
        }, {
            "type": "100%",
            "tag": 1
        }, {
            "type": "150%",
            "tag": 1.5
        }, {
            "type": "200%",
            "tag": 2
        }, {
            "type": "300%",
            "tag": 3
        }]
    }

    id: root
    modality: Qt.NonModal
    content: QUIShapeRectangle {
        height: internal.categoryIds.length * internal.itemHeight + 12
        width: 98
        radius: 8
        color: LVColor.Black1

        Column {
            anchors.fill: parent
            anchors.margins: 6

            Repeater {
                model: internal.categoryIds.length
                
                PopupItem {
                    height: internal.itemHeight
                    configId: internal.categoryIds[index]["type"]
                    rateText: internal.categoryIds[index]["type"]
                    configdata: internal.categoryIds[index]
                    selectIconVisible: curSelectItemId === configId
                    onClickItemCallback: root.onItemClick
                    previewIconVisible: false
                }
            }
        }
    }

    function onItemClick(configdata){
        curSelectItemId = configdata["type"]
        scaleChanged(parseFloat(configdata["tag"]))
        root.close()
    }
}