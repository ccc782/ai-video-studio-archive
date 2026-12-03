:import QtQml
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
import FeedFlow
import GeneralBizUI
import HomeScene
import Purchase

Item {
    id: root
    width: parent.width
    height: parent.height

    property alias detailViewModel: feedItemDetail.detailViewModel

    TemplateComponentsPageMask {
        id: mask
        onClicked:{
            feedItemDetail.closeDetailPage()
        }
    }

    // 模板详情页面，单击模板后出现
    FeedItemDetail {
        id: feedItemDetail

        visible: parent.visible

        pagerEnabled: false

        onXChanged: {
            let newX = (parent.width - width) / 2
            if (feedItemDetail.x != newX) {
                feedItemDetail.x = newX
            }
        }

        //ui稿填充比：feed流二级界面相对于feed流窗口
        property var detailWidthRatio: templateLayHorizontal? (1015/1055) : (670/1055)
        property var detailHeightRatio: templateLayHorizontal? (502/704) : (608/704)
        z: 1

        FeedItemDetailInternal {
            id: internal
        }

        anchors {
            verticalCenter: parent.verticalCenter
            verticalCenterOffset: 0
            horizontalCenter: parent.horizontalCenter
            horizontalCenterOffset: FeedFlowUtils.templateArchOptEnabled ? 24 : (-HomePageViewModel.leftTabWidth / 2)
        }

        width: {
            if (FeedFlowUtils.templateArchOptEnabled) {
                return internal.calculateSize(parent).width
            }

            if(templateLayHorizontal){
                var temWidth = parent.width - 40
                var temHeight = (heightWidthRatio*temWidth)
                var minHeight = (parent.height - 36 - 40)
                if(temHeight >= minHeight){
                    temWidth = ((minHeight)/temHeight)*temWidth
                }
                return temWidth
            }else{
                return (height/heightWidthRatio)
            }
        }
        height: {
            if (FeedFlowUtils.templateArchOptEnabled) {
                return internal.calculateSize(parent).height
            }
            
            if(templateLayHorizontal){
                return (heightWidthRatio*width)
            }else{
                var temHeight = (detailHeightRatio*parent.height)
                var temWidth = (temHeight/heightWidthRatio)
                var minWidth = (parent.width - 40)
                if(temWidth >= minWidth){
                    temHeight = (minWidth/temWidth)*temHeight
                }

                return temHeight
            }
        }
        
        onVisibleChanged: {
            if (visible) {
                HomePageViewModel.showBlockingContent = true
            } else {
                HomePageViewModel.showBlockingContent = false
                root.visible = false
            }
        }
    }
}