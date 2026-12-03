import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import VECreator
import GeneralBiz
import GeneralBizUI


import FusionUI
import MaterialPanel
import SceneManager
import DigitalHuman
Item {
    id: root
    property AiModelCategoryViewModel categoryViewModel: null
    property bool isTrendingLoading: categoryViewModel.isTrendingLoading
    
    Component.onCompleted: {
        init()
    }
    function init() {
        if (categoryViewModel) {
            categoryViewModel.getData()
        }
    }
    
    ListModel {
        id: categoryModel
    }
    //Tab组件
    CanDropExpandCategoryViewEx {
        id: categoryTabContainer
        anchors.top: parent.top
        width: parent.width
        height: 24
        needColor: true
        categoryDataModel: categoryModel
        categoryModelControl: categoryViewModel
        popWinCloseAfterClick: true
        needScollToStart: false
        topMargin: 0
        bottomMargin: 0
        onClickedIndex:(index, categoryInfo)=>{
            console.log("catagory select index:" + index + ",categoryId:" + categoryInfo.categoryId + ",categoryName:" + categoryInfo.categoryName)
            root.categoryViewModel.refreshDataByCategory(categoryInfo.categoryId)
        }

        onCurrentSelectIndexChanged:{
            
        }

        onShowTab:(index, categoryInfo)=>{
            root.categoryViewModel.showCategoryTab(categoryInfo.categoryId)
        }
    }
    
    Text {
        id: titleTips
        font: LVFont.ButtonRegular11
        color: LVColor.Text_Placeholder
        width: parent.width
        text: i18n.tr("pc_clothvideo_desc_pose")
        anchors.top: categoryTabContainer.bottom
        anchors.topMargin: 12
        wrapMode: Text.WordWrap
    }
    
    //模特动作
    VECollectionView {
        id: collectionClipView
        anchors.top: titleTips.bottom
        anchors.topMargin: 12
        anchors.bottom: parent.bottom
        visible: root.categoryViewModel.loadStatus == VEEffectCollectionViewModel.LoadSuccess
        baseViewModel: categoryViewModel
        acceptMouseWheel: true
        mouseAreaAccepted: true
        interactive: true
        enableScroll: true
        color: LVColor.Clear
        clip: true
        itemWidth: 86
        itemHeight: 114
        itemRowSpacing: 28
        itemColSpacing: 16
        bottomMargin: 0
        rightMargin: 0
        topMargin: 6
        //for title
        contentBottomMargin: 24
        cacheBuffer: 500
        onBaseViewModelChanged: {
            if (baseViewModel) {
                baseViewModel.collectionView = collectionClipView.collectionView
            }
        }
            }
    
    
    LoadTipPanel {
        id: loadingImage
        width: parent.width
        anchors.top: root.isTrendingLoading ? categoryTabContainer.bottom : parent.top
        anchors.bottom: parent.bottom
        visible: isLoading || (root.categoryViewModel && root.categoryViewModel.loadStatus == VEEffectCollectionViewModel.LoadError)
        isLoading: root.categoryViewModel && root.categoryViewModel.loadStatus == VEEffectCollectionViewModel.Loading || root.isTrendingLoading
        onSignalRetry: {
            root.init()
        }
    }
}
