qimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import WebReview
import FeedFlow
import MaterialPanel
import PersonalPage
Item{
    id: root
    property StickerPanelControl panelViewModel: null
    property PanelFactoryViewModel panelFactory: null
    property DetailFactoryViewModel detailFactory: null
    property bool isWorkPanel: panelViewModel ? panelViewModel.isWorkPanel : false
    property int itemHeight: panelViewModel ? panelViewModel.itemHeight : 113

    PersonalPanelComponents.CardCategoryPanel {
        id: panel
        itemComJson: '{"width":92,"height":'+itemHeight+',"vmCategoryName":"ITEM_VIEW_MODEL","itemCategoryName":"PERSONAL_CARD_ITEM","qmlPath":"qrc:/GeneralBiz/personal_page/panel/sticker/StickerPanelItem.qml"}'
        loaderComJson: '{"height":30,"vmCategoryName":"LOADER_VIEW_MODEL","itemCategoryName":"PERSONAL_LOADER_ITEM","qmlPath":"qrc:/GeneralBiz/personal_page/panel/components/PersonalLoadMoreItem.qml"}'
        anchors.fill: parent
        flowGridColumnSpacing: CAPCUT ? 24 : 21
        Component.onCompleted: {
            panelViewModel?.componentCompleted(panel)
        }
        onSigContentYChanged: function(scroll_up) {
            var is_bottom = (panel.contentHeight - panel.height) == panel.contentY
            if(is_bottom && !scroll_up){
                panelViewModel?.viewScrollLoadMore()
            }
        }
    }

    //PersonalPanelComponents.PublishEntryItem{
    //    id: publish
    //    anchors.right: parent.right
    //    anchors.rightMargin: 30
    //    anchors.bottom: parent.bottom
    //    anchors.bottomMargin: 40
    //    visible: (panelFactory ? panelFactory.publishEntryVisible : false)
    //    onPublishClicked:{
    //        panelViewModel?.publishClicked()
    //    }
    //}
}
