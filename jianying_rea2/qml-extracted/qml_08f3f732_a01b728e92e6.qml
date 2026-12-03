import QtQuick
import GeneralBizUI
import Export

Item {
    id: root
    property ExportAlgPreviewPlayerViewModel viewModel: ExportAlgPreviewPlayerViewModel{}
    property alias uri: player.uri
    property alias isPlaying: player.isPlaying

    function play() {
        if (uri) {
            player.start(true, false)
            player.resume()
            root.viewModel.trackingPreviewAction("play")
        }
    }
    function continuePlay() {
        player.resume()
    }
    function stop() {
        player.stop()
    }

    function pause() {
        player.pause()
        root.viewModel.trackingPreviewAction("pause")
    }

    PlayerPreviewControl {
        id: playerPreview
        visible: true
        anchors.fill: parent
    }

    SingleResourcePlayer {
        id: player
        visible: false
        anchors.fill: parent
        repeat: true
        Component.onCompleted: {
            viewModel.beforeCreate(root)
            player.create()
            player.addPaintedControl(playerPreview)
        }
        onUriChanged: {
            root.play()
        }
    }
}
