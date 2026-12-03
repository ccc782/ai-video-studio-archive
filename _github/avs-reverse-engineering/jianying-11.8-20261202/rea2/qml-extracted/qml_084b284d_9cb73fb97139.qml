(import QtQuick
import QtQuick.Controls
import FusionUI
import TimeLine

ListView {
    id: listView

    property bool isMenuClosed: true
    property bool isActive: false
    property bool enableRenameOpt: false
    property int dragOverIndex: -1
    // 基础属性设置
    width: parent.width
    height: parent.height
    spacing: 0
    clip: true
    orientation: ListView.Horizontal
    interactive: false
    flickableDirection: Flickable.HorizontalFlick
    highlightMoveDuration: 0
    cacheBuffer : 100000

    delegate: MainTimelineTabItem {
        id: delegateItem

        timelineName: TimelineName
        timelineId: TimelineId
        isCurrent: IsActive
        isMainTimeline: IsMainTimeline
        isScriptRoughCut: IsScriptRoughCut
        timelineShieldMaskVisible: TimelineShieldMaskVisible
    }

    signal dragOutOfArea(int index, var position)
    signal dragIndicatorChanged(bool visible, int posX)
    signal moveItem(int from, int to)
    signal refreshItem()
    signal dragStart(var startItem)
    signal dragMove(bool visible, var startItem, var mousePos)
    signal dragDrop()
    signal rightClickTab(int index)
    signal clickTab(int index, var timelineId)
    signal dragSegmentEnter(var mousePos)
    signal dragSegmentMove(var mousePos)
    signal dragSegmentExit(var mousePos)
    signal renameTab(int index, string newName)
    signal setRename(int index)
    signal closeRoughCutGuide(var timelineId)
    // 处理拖出区域信号
    onDragOutOfArea: {
        
    }

}
