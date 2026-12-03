	|import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import PersonalPage
Item {
    id: root

    property PanelFactoryViewModel viewModel: PanelFactoryViewModel{}
    property int loadStatus: viewModel.loadStatus
    property bool isLoadSuccess: loadStatus === PersonalPageProperty.LoadingStatus.Finish
    property bool isLoadFail: loadStatus === PersonalPageProperty.LoadingStatus.Fail
    property bool isLoading: loadStatus === PersonalPageProperty.LoadingStatus.Loading
    property bool isEmpty: loadStatus === PersonalPageProperty.LoadingStatus.Empty

   StackLayout {
       id: stack
       anchors.fill: parent
       currentIndex: {
           if(isLoading || isLoadFail)return 0
           if(isEmpty) return 1
           return 2
       }

       //loading面板
       Item{
           //LoadTipPanel里面直接用了anchors，在layout布局里用这个会报错
           Layout.fillWidth: true
           Layout.fillHeight: true
           LoadTipPanel {
               id: loadingImage
               loadingText: i18n.tr("pc_loading_2")
               rightBottomRadius: 8
               color: LVColor.Clear
               isLoading: root.isLoading
               onSignalRetry:{
                    viewModel.refreshCurrentPanel()
               }
           }
       }

       //空面板
       PanelEmptyPage {
           id: emptyPage
           curPanelName: viewModel.curPanelName
           Layout.fillWidth: true
           Layout.fillHeight: true
        //    PersonalPanelComponents.PublishEntryItem{
        //         id: publish
        //         anchors.right: parent.right
        //         anchors.rightMargin: 30
        //         anchors.bottom: parent.bottom
        //         anchors.bottomMargin: 40
        //         visible: viewModel.publishEntryVisible
        //         onPublishClicked:{
        //             viewModel.publishEntryClicked()
        //         }
        //     }
       }

       //数据面板
       Item {
           id: content
           Layout.fillWidth: true
           Layout.fillHeight: true
           Component.onCompleted: {
               viewModel?.setPanelContentItem(content)
           }
       }
   }

}
