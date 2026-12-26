<?php

namespace App\Http\Controllers;

use App\Http\Resources\MemberResource;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class SessionController extends Controller
{
    public function store(Request $request): MemberResource
    {
        if ($request->has('profile') && app()->environment('local', 'testing')) {
            $alias = $request->validate(['profile' => ['required', 'string', 'in:minji,hyunwoo,seoyeon']])['profile'];
            $credentials = ['email' => $alias.'@spaceflow.test', 'password' => 'SpaceFlow!24'];
        } else {
            $credentials = $request->validate([
                'email' => ['required', 'email', 'max:150'],
                'password' => ['required', 'string', 'max:200'],
            ]);
        }
        if (! Auth::attempt($credentials)) {
            throw ValidationException::withMessages(['email' => '이메일 또는 비밀번호를 확인해 주세요.']);
        }
        $request->session()->regenerate();

        return new MemberResource($request->user());
    }

    public function current(Request $request): MemberResource
    {
        return new MemberResource($request->user());
    }

    public function destroy(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
