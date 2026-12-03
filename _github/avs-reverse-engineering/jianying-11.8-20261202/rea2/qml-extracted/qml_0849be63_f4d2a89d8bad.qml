"import QtQuick
import TimeLine
import VECreator

Item {
    id: root

    property MainTimeLineSpeedControlViewModel viewModel: null

    visible: viewModel && viewModel.visible

    ListView {
        id: listView
        anchors.fill: parent
        model: viewModel
        delegate: Item {
            id: delegateItem
            height: listView.height
            width: model.modelData.width * viewModel.pixelSize
            MainTimeLineSpeedControlItem {
                id: speedControlItem
                anchors.fill: parent
                viewModel: model.modelData
                isCurveSpeed: root.viewModel.speedMode === MainTimeLineSpeedControlViewModel.SpeedModeCurve
                hiddenHeaderControl: root.viewModel.hiddenHeaderControl
            }

            function hoverSpeedControlArea(point) {
                return speedControlItem.hoverSpeedControlArea(point)
            }
        }
        orientation: Qt.Horizontal
        layoutDirection: Qt.LeftToRight
        interactive: false
    }
    
    function hoverSpeedControlArea(point) {
        var isHover = false
        
        for(var i=0; i< listView.count; i++) {
            var item = listView.itemAtIndex(i)
            if (root.visible && item.hoverSpeedControlArea(item.mapFromItem(root, point.x, point.y))) {
                console.log("[SpeedControlView]hover, pointX = " + point.x + ", pointY = " + point.y + ", index = " + i)
                isHover = true
            }
        }
        return isHover
    }
}
