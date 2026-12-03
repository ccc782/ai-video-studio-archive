limport QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI

import VECreator
QUITreeClipView {
    id: root
    anchors.fill: parent

    property var curSelectItemKeys: []
    signal cellTextClicked(var cellKey)
    signal expandItem(bool expand, string key)

    onViewModelChanged: {
        viewModel.treeView = root.treeView
    }

    Connections {
       target: viewModel

       function onCurSelectedItemKeys(keys) {
           if(curSelectItemKeys !== keys) {
               curSelectItemKeys = keys
           }
       }
       
       function onMarkerClicked(expand, key) {
           expandItem(expand, key)
       }
    }

    Connections {
       target: viewModel

       function onCellTextClicked(cellKey) {
           cellTextClicked(cellKey)
       }
    }

    color: LVColor.Clear
    allowEmptySelected: false
    selection: NoneSelection
    markerShowed: false
    indentationMarkerFollowsCell: false
    indentationPerLevel: 0
    verticalScrollbarVisible: true
    itemSpacing: 12
    treeViewTopMargin: 16
    treeViewBottomMargin: 16
}
