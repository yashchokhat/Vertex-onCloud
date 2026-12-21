package main

import (
	"context"
	"embed"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"log"
	"net/http"
	"time"
	"vertex.local/oncloud/internal/setup"
)

//go:embed all:frontend/dist
var assets embed.FS

func listBuckets(ctx context.Context, c *http.Client, base string) error {
	client := s3.New(s3.Options{Region: setup.Region, BaseEndpoint: aws.String(base), UsePathStyle: true, Credentials: credentials.NewStaticCredentialsProvider("test", "test", ""), HTTPClient: c, RetryMaxAttempts: 1})
	_, err := client.ListBuckets(ctx, &s3.ListBucketsInput{})
	return err
}

type Bootstrap struct{ runner *setup.Desktop }

func (b *Bootstrap) Dispatch(q setup.Request) setup.Reply { return b.runner.Dispatch(q) }
func sign(ctx context.Context, r *http.Request, hash, region string) error {
	return v4.NewSigner().SignHTTP(ctx, aws.Credentials{AccessKeyID: "test", SecretAccessKey: "test"}, r, hash, "s3", region, time.Now().UTC(), func(o *v4.SignerOptions) { o.DisableURIPathEscaping = true })
}
func main() {
	var app *application.App
	pick := func(kind, name string) []string {
		switch kind {
		case "save":
			v, e := app.Dialog.SaveFile().SetFilename(name).PromptForSingleSelection()
			if e == nil && v != "" {
				return []string{v}
			}
		case "folder":
			v, e := app.Dialog.OpenFile().CanChooseDirectories(true).CanChooseFiles(false).PromptForSingleSelection()
			if e == nil && v != "" {
				return []string{v}
			}
		case "files":
			vs, _ := app.Dialog.OpenFile().PromptForMultipleSelection()
			return vs
		}
		return nil
	}
	runner := setup.NewDesktop(listBuckets, pick, sign)
	app = application.New(application.Options{Name: "Vertex onCloud", Description: "Local Floci AWS setup", Services: []application.Service{application.NewService(&Bootstrap{runner})}, Assets: application.AssetOptions{Handler: application.BundledAssetFileServer(assets)}, Mac: application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true}, OnShutdown: runner.Cancel})
	w := app.Window.NewWithOptions(application.WebviewWindowOptions{Title: "Vertex onCloud", Width: 1120, Height: 720, URL: "/", InitialPosition: application.WindowCentered, BackgroundColour: application.NewRGB(5, 7, 10)})
	w.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if runner.Busy() {
			e.Cancel()
			app.Event.Emit("vertex:closing")
		}
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
